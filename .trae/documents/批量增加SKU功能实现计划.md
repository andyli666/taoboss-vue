# 批量增加SKU 功能实现计划（按商品动态 Schema 版）

> 本版替代上一版的「静态 schema 快照」方案。核心变化：**规格选项不再由前端固定，改为按商品实时读取 schema**；前端只提交「属性名 + 值名」的语义组合，`pid/vid` 映射与 SKU 结构构造全部放在后端、在提交前逐商品重新拉取 schema 完成。

## 1. 问题与结论

不同商品的 `alibaba.item.edit.schema.get` 结果可能三处不同，不能复用同一套 SKU 数据结构：

| 差异点 | 表现 | 影响 |
| --- | --- | --- |
| 销售属性集合 | 有的商品只有「颜色分类」，有的有「颜色分类+尺码」，pid 也可能不同 | 固定两维表单会把「无尺码」的商品全部判错 |
| 属性值集合 | 同属性下的可选值不同（类目/商品已维护值不同）、vid 不同 | 固定 vid 列表在别的商品上无效，甚至写到错误值 |
| SKU 结构 | 尺码是 `complex`（分组 + 号型表），SKU 上限、`skuQuality` 可选项也可能不同 | 拼好的 `properties` 串无法通用 |

**结论**：前端不做 vid 绑定，只做「语义选择」；后端在每个商品的提交前调用 `alibaba.item.edit.schema.get` 拿最新 schema，按「属性名 → 值名」在该商品 schema 内定位 `pid/vid`，构造 `field[id=sku]/complex-values` 后提交。这样天然兼容任意属性结构，也满足「不能复用同一套数据结构」的要求。

## 2. 现状与可复用能力

- 前端参考实现 `src/views/batch-update/sku-image/`：双 Tab（范围修改 / 列表修改）、预览、立即+定时+重复周期、修改记录、成功/出错/跳过明细、恢复/重试、额度提示、任务进度轮询——本次全部保留。
- 后端已有能力（`d:\Dev\Workspace\go\taoboss-go`，仅阅读，不修改）：
  - `TaobaoItemClient.getItemSchemaWithSession(ctx, numIid, session)`：单商品拉 schema。
  - `RenameItemSkuProps`（`taobao_sku_prop_name.go`）：schema.get → 改写 `saleProp` 值列表与 SKU 引用 → `alibaba.item.edit.submit`，并处理 `IC_OPTIMISTIC_LOCKING_CONFLICT` 重试；尺码 `complex` 的号型结构在 `saleProp/p-20509/.../size-*` 下。
  - `ApplyPriceSchema`（`taobao_item_client.go:595`）：按 `field[id=sku]/complex-values` 定位 SKU 并改写子字段，可作为「追加 SKU」的构造参照。
  - `BatchUpdateCatPropService.Preview`：预览阶段逐商品 `schema.get`（20 QPS 节流）的先例；`batch-update-price/get-skus` 可批量查 SKU。
- 前端无法直连 TOP（需要店铺 session），因此**必须由后端提供「按商品读取销售属性」的接口**；按项目规则本次只改前端，后端接口按第 6 节契约补齐。

## 3. 新数据流

```
① 选范围(FormShop) ──► ② POST /get-sku-props（逐商品 schema.get）
                             │ 返回每商品 saleProps + 现有 skus
                             │ 并按「销售属性结构指纹」聚合 groups + 组内共同值 commonValues
                             ▼
③ 前端按分组渲染：默认选中商品数最多的分组；属性选择器只显示该组属性，
   选项 = 该组 commonValues（标出「N 个商品无此值」）
                             │ 生成 semantic combos + groupSignature
                             ▼
④ POST /preview（只传名称组合 + 分组签名 + 价格/库存/编码/条码/分类/标题/发货时间）
                             │ 后端逐商品重新 schema.get：
                             │  · 同分组 → 定位 pid/vid → 构造候选 SKU
                             │  · 其他分组 → 标记 skipped（销售属性结构不同），不报错
                             ▼  返回 newSkus / hasChange / skipMsg（缺属性、值不存在、已存在、超上限、结构不同）
⑤ POST /create-task ──► 任务执行：**再次** schema.get（不复用预览结果）
                             │ 追加 complex-values；必要时同步 saleProp 值列表
                             ▼  alibaba.item.edit.submit（乐观锁冲突重试）
⑥ 记录新增 skuId ──► 「恢复」= 删除本次新增的 SKU
```

关键点：

1. **两次读取都要最新**：预览用于展示判断，提交前必须重新拉取（用户可能在预览后改了商品；schema 也可能因其他渠道变更）。任务的每条记录以提交时 schema 为准。
2. **前端零 vid**：payload 中不出现 `pid/vid`，避免跨商品误用；vid 只在后端单商品上下文内解析。
3. **逐商品失败隔离**：某商品 schema 读取失败/属性不匹配只标记该商品失败或跳过，不影响同批其他商品（与现有批量功能一致）。

## 4. 属性与值的匹配规则（后端实现约定）

0. **结构分组（新增）**：
   - 指纹 `signature` = 该商品销售属性按 pid 升序拼接的 `pid|属性名|type`（尺码等 `complex` 追加其分组结构，如 `p-20509|尺码|complex:136553091-men_sport_tops`）。
   - 同签名的商品归为一组；`get-sku-props` 返回 `groups:[{signature, propNames, count, numIids, commonValues}]`，`commonValues[属性名] = [值名...]` 为该组所有商品都存在的值（值名归一后比较，容忍 vid 不同）。
   - `commonValues` 为空（同组内值也完全不一致）时，该组标记 `empty=true`，前端提示「该组商品可选值无交集，请改用列表修改」。
   - 分组只解决「结构不同」；值层面差异在组内用交集处理，不升级为分组。

1. **属性匹配**：按前端 `propName` 在该商品 schema 的 `field[id=saleProp]`（含 `customSaleProp`）子字段中匹配，优先级：
   - 属性名完全一致 → 去空格/全半角归一后一致 → 去掉「分类/规格」后缀后一致（如「颜色」↔「颜色分类」）。
   - 匹配不到 → 跳过该商品，`skipMsg = "该商品没有「尺码」销售属性"`。
   - 匹配到多个 → 用该商品现有 SKU 的 `properties` 反查实际使用的 pid，仍冲突则跳过并提示。
2. **值匹配**：在该属性 `options/option` 的 `displayName`（含 `complex-value/values@inputValue`）中匹配值名：
   - 精确 → 归一后匹配（空格、全半角、大小写）。
   - 匹配不到：默认**跳过**（`skipMsg = "值「180/96A」不存在，该商品可用值：..."`）；若开启「允许自定义值」，按 schema 规则写入 `<value inputValue="自定义值">负数</value>`，同一 inputValue 复用同一负数，并同步 `saleProp` 值列表与 SKU 引用。
   - 尺码 `complex`：值挂在下级 `size-<groupId>` 字段，需要同时写入分组字段（`p-20509-sizeGroup`）与号型字段。
3. **追加 SKU**：在 `field[id=sku]` 下新增 `complex-values`：
   ```xml
   <complex-values>
     <field id="props" type="complex">
       <complex-value>
         <field id="p-1627207" name="颜色分类" type="singleCheck"><value inputValue="白色">28320</value></field>
         <field id="p-20509" name="尺码" type="singleCheck"><value inputValue="180/96A">3273541</value></field>
       </complex-value>
     </field>
     <field id="skuPrice"><value>100.00</value></field>
     <field id="skuStock"><value>100</value></field>
     <field id="skuOuterId"><value>...</value></field>
     <field id="skuBarcode"><value>...</value></field>
     <field id="skuQuality"><value>mainSku</value></field>
     <field id="skuTitle">...</field>
     <field id="skuDeliveryTime">...</field>
   </complex-values>
   ```
   仅写商品 schema 中实际存在的字段；值必须在 `saleProp` 定义中存在（否则先补值）。
4. **校验与跳过**：已存在相同属性组合 → `skipMsg="该规格组合已存在"`；SKU 数将超上限 → `skipMsg="SKU 数已达上限"`；价格/库存越界 → 失败并回传原因。
5. **并发/限流**：单商品 1 次 schema.get + 1 次 edit.submit，沿用 20 QPS 节流；乐观锁冲突重试 1 次；任务串行或有限并发，进度按商品计数。
6. **恢复**：任务成功时记录新增的 `skuId`（提交后重新拉 schema 或以 `properties` 反查），恢复 = 从 schema 移除对应 `complex-values` 后 `edit.submit`（等价删除该 SKU）；不可恢复（未记录到 skuId / 商品已下架）时 `recoverable=false`。

## 5. 前端改动（文件级）

### 5.1 `src/views/batch-update/sku-add/index.vue`

同 `sku-image/index.vue`：面包屑「首页 / 批量修改 / 增加SKU」、`BatchQuotaTip`、双 Tab（`shop`/`list`，`lazy`）、`quotaStatus` 来自 `GET /api/v1/batch-update-sku-add/quota-status`。

### 5.2 `src/views/batch-update/sku-add/skuAddSchema.js`

由「静态选项源」降级为「**字段规则与工具**」，不再导出颜色/尺码列表：

- `SKU_FIELD_RULES`（默认值取自 schema.xml，接口返回规则时以接口为准）：`price{required,>0,<10000000,precision:2}`、`stock{required,integer,min:0}`、`outerId{maxBytes:64}`、`barcode{maxBytes:32}`、`skuTitle{minChars:20,maxChars:30}`、`deliveryTime{options:1..15}`、`skuQuality{默认 mainSku}`。
- `byteLength(str)`、`validateSkuForm(form, rules)`、`comboKey(values)`（按 `propName` 排序拼接，用于去重）、`parsePropertiesText(propertiesName)`（`pid:vid:名:值` → `[{propName,propValue}]`）、`formatValues(values)`。
- 已选值 → 提交结构：
  ```js
  { combos: [{ values: [{ propName: '颜色分类', propValue: '白色' }, { propName: '尺码', propValue: '180/96A' }] }], ... }
  ```

### 5.3 `src/views/batch-update/sku-add/SkuAddShopEdit.vue`（范围修改）

1. **读取规格并分组**：筛选条件变化（`formShopChange`，防抖 500ms）或点击「读取商品规格」时，`POST /get-sku-props` `{ filterForm }`，返回：
   ```json
   { "total": 42,
     "rows": [{ "numIid": 1, "status": "ok|read_failed|parse_failed", "msg": "",
                "saleProps": [{ "pid": "1627207", "name": "颜色分类", "type": "multiCheck",
                                "options": [{ "vid": "28320", "name": "白色" }] }] }],
     "groups": [{ "signature": "1627207|颜色分类|multiCheck;20509|尺码|complex:...",
                  "propNames": ["颜色分类", "尺码"], "count": 32, "empty": false,
                  "commonValues": { "颜色分类": [{ "name": "白色", "supportedCount": 32 }],
                                    "尺码": [{ "name": "180/96A", "supportedCount": 30 }] } }] }
   ```
   读取中显示 loading，失败可重试。
2. **分组切换**：顶部「规格结构」区域显示「共 42 个商品，检测到 2 种规格结构」，单选/下拉切换分组（默认商品数最多的组），并显示「当前分组 32 个商品，其余 10 个将跳过（可切换分组或改用列表修改）」；分组 `empty=true` 时提示该组可选值无交集，禁用其配置。
3. **动态属性选择器**：按当前分组的 `propNames` 渲染，每个属性一个多选下拉（选项 = 该组 `commonValues`，可搜索，值后标注「N 个商品无此值」）；不再硬编码「颜色分类/尺码表」。组合数 = 各维选中值数量乘积，实时提示「本次将为该分组每个商品新增 N 个SKU」。
4. **统一 SKU 参数**：价格（必填，两位小数）、库存（必填，整数）、商家编码（≤64 字节）、商品条形码（≤32 字节）、SKU分类（下拉，默认单品）、SKU搜索标题（20~30 字符）、发货时间（1~15 天，选填）；「跳过已存在相同规格组合」默认勾选。校验用 `validateSkuForm`。
5. **预览**：`POST /preview`（`timeout: 120000`），body = `{ filterForm, updateContentForm: { groupSignature, combos, price, stock, outerId, barcode, skuQuality, skuTitle, deliveryTime, skipExists } }`。预览展示范围内**全部**商品：同分组按规则计算 `hasChange`，其他分组行状态显示「销售属性结构不同（仅颜色分类），将跳过」并提供「切换到此分组」快捷入口。表格列：序号 / 商品信息（图+标题+ID+一口价+状态）/ 已有SKU数 / 新增SKU规格（逐行 `propertiesName`）/ 新增SKU价格库存 / 修改状态（待增加 / 无变化 + `skipMsg`）。新增内容高亮 `#FF9900`；表格充满容器、商品信息列 350px、价格两位小数无 ￥。
6. **执行方式**：立即 / 定时（`taskTime` + `repeat` 0~4），按钮文案与禁用逻辑同参考（`updatableCount = rows.filter(hasChange).length`）；额度不足直接阻断，`dailyLimit=0` 显示「今日不限量」。
7. **进度/记录**：2s 轮询 `task-progress`；`get-shop-record` 分页 + `activeCount>0` 时 30s 刷新；取消 `pending` 任务；`SkuAddShopDetail` 的 `task-created` 复用 `handleTaskCreated`。
8. 差异说明：去掉原图读取/重新读取与「SKU名称包含/排除」；「恢复」文案改为「恢复将删除本次新增的SKU」。

### 5.4 `src/views/batch-update/sku-add/SkuAddShopDetail.vue`

同 `SkuImageShopDetail.vue` 三 Tab（成功/出错/跳过）：列改为 商品信息 / 新增SKU属性 / 新增SKU参数（价格、库存、商家编码、条形码）/ 备注（省略+复制）/ 操作；成功 Tab 保留 `排除之前恢复成功的`、`recoverable !== false` 可选、全量分页收集 id；恢复/重试走 `create-task`（`action=recover|retry`）→ `emit('task-created')`。接口 `get-shop-record-details`（`status` 1/0/-1）。

### 5.5 `src/views/batch-update/sku-add/SkuAddListEdit.vue`（列表修改）

- `FormList :withSku="true"`；`handleLoaded` 删除 `item.children`，初始化 `newSkus:[]`、`updateStatus:''`、`failMsg:null`，并用 `parsePropertiesText` 展示已有规格。
- 加载后按当前页 `numIids` 调 `POST /get-sku-props`（≤100/批）拿每个商品的 `saleProps`，存到行上 `row.saleProps`；读取失败的行显示「读取规格失败 · 重试」，禁用「添加SKU」。
- 列：商品信息 / 已有SKU（规格+价格+库存）/ 新增SKU（逐行规格名+价格+库存+编码+条码+删除）/ 状态（成功/失败 tooltip/未修改）/ 操作（保存修改、修改记录）；表头「批量保存修改」。
- 「添加SKU」打开 `SkuAddSkuDialog`，传入该行 `saleProps` 动态渲染属性选择；确认后 push 到 `row.newSkus`，并做「与已有组合/本行新增组合」重复校验（`comboKey` 按 `propName` 排序比较）。
- 保存：`POST /save-list-detail` `{ numIid, skus:[{ combos:[{values:[{propName,propValue}]}], price, quantity, outerId, barcode, skuQuality, skuTitle, deliveryTime }] }`；成功后合并进已有SKU、清空 `newSkus`、`updateStatus='success'`、`emit('refreshQuota')`。
- 批量保存 `POST /batch-save-list` `{ rows:[...] }`，确认框「即将为 N 个商品新增 M 个SKU」，结果 alert；失败则 `formListRef.getItems()`。
- `SkuAddListDetail` 恢复/重试：`recover-list-detail` / `retry-list-detail`（`{ ids }`）。

### 5.6 `src/views/batch-update/sku-add/SkuAddSkuDialog.vue`

Props：`saleProps`（该商品的销售属性定义，来自 `get-sku-props`）。动态渲染：为每个属性渲染下拉（`multiCheck` 多选、`singleCheck` 单选、`complex` 选分组后再选值）；参数区同 5.3 第 3 点；确定时 `validateSkuForm` 校验后 `emit('confirm', {...})`。

### 5.7 `src/views/batch-update/sku-add/SkuAddListDetail.vue`

同 `SkuImageListDetail.vue`：序号 / 商品信息 / 新增SKU属性 / 新增SKU参数 / 状态 / 出错原因（tooltip+复制）/ 操作（恢复、重试）。接口前缀 `batch-update-sku-add`。

### 5.8 入口注册（各一行）

1. `src/router.js`：在 `sku-image` 后新增 `path:'sku-add'`，`default: () => import('./views/batch-update/sku-add/index.vue')`，`aside: Aside.vue`，`meta:{ title:'批量增加SKU' }`。
2. `src/views/batch-update/components/Aside.vue`：`<el-menu-item index="/batch-update/sku-add">增加SKU</el-menu-item>`（「修改SKU图片」之后）。
3. `src/components/TopMenu/index.vue`：批量修改 children 新增 `{ index:'/batch-update/sku-add', label:'批量增加SKU', icon:'➕', desc:'按商品规格批量新增SKU，可定时执行' }`。
4. `src/views/Workbench.vue`：`batchModules` 新增 `{ name:'增加SKU', desc:'按商品规格批量新增SKU', icon:'➕', path:'/batch-update/sku-add' }`。

> `src/views/item/List.vue` 的批量修改下拉只列价格/库存/标题，不含 sku-image，保持一致**不改**。

## 6. 接口契约（前缀 `/api/v1/batch-update-sku-add`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/quota-status` | 版本限额（同参考） |
| POST | `/get-sku-props` | **新增**：`{ numIids }` 或 `{ filterForm }`；逐商品 `schema.get`，返回 `rows[{numIid,status,msg,saleProps,skus}]` + `groups[{signature,propNames,count,empty,commonValues}]`（传 filterForm 时按筛选取商品、算结构分组与组内交集） |
| POST | `/preview` | `{ filterForm, updateContentForm }`（含 `groupSignature` + 语义 combos）；逐商品重新 `schema.get` 校验，结构不同分组标记跳过；返回 `rows[{numIid,title,picUrl,price,approveStatus,existingSkuCount,newSkus,hasChange,skipMsg,skipCode}]` |
| POST | `/create-task` | 立即执行；`action=recover|retry` 时恢复/重试源记录 |
| POST | `/create-scheduled-task` | 定时/循环任务 |
| POST | `/cancel-task` | `{ taskId }` |
| GET | `/task-progress?task_id=` | `{status,progress,total,success,fail,skip,message}` |
| POST | `/get-shop-record` | `{page,pageSize}` → `rows` + `total` + `activeCount` |
| POST | `/get-shop-record-details` | `{recordId,status:1|0|-1,page,pageSize}` |
| POST | `/save-list-detail` | 列表单行保存 |
| POST | `/batch-save-list` | 列表批量保存 |
| POST | `/get-list-details` | 列表修改记录 |
| POST | `/recover-list-detail` | `{ids}` 删除新增SKU |
| POST | `/retry-list-detail` | `{ids}` 重试 |

> 后端实现要点已在第 4 节给出：`get-sku-props`、`preview`、任务执行三处均需按商品调用 `alibaba.item.edit.schema.get`，不得缓存跨商品复用；提交走 `alibaba.item.edit.submit`（与 sku-prop-name 一致），并记录新增 `skuId` 以支持恢复。

## 7. 假设与决策

1. **后端依赖**：`get-sku-props` 及 `batch-update-sku-add` 其余接口当前不存在；按「只改前端」规则，本次只实现前端并按上述契约对接，后端补齐后即可联调。前端对 `404/失败` 做非白屏兜底（`request.js` 统一提示，页面显示「规格读取失败 · 重试」）。
2. **规格选项唯一来源是接口**：删除静态颜色/尺码常量，避免跨商品 vid 误用；`schema.xml` 仅用于确定字段规则默认值与校验阈值。
3. **范围修改按分组处理**：按销售属性结构指纹分组，一次配置一组（默认商品数最多的组）；组内取属性/值交集，其他分组在预览中标记「结构不同，将跳过」并提供切换入口；不阻断用户、不要求重选商品。组内值无交集时提示改用列表修改。
4. **组合规则**：所选各属性值笛卡尔积；默认跳过已存在相同组合。
5. **恢复语义**：删除本次新增 SKU；未记录 skuId 的记录 `recoverable=false`。
6. **视觉规范**：新增值高亮 `#FF9900`；价格两位小数无 ￥；库存无单位；表格横向充满、商品信息列 350px。
7. **不改动**：`FormShop.vue`、`FormList.vue`、`BatchQuotaTip.vue`，以及 `taoboss-go` 任何代码。

## 8. 验证步骤

1. `npm run build` 通过。
2. 路由/菜单：`/batch-update/sku-add` 可访问，Aside/TopMenu/工作台入口正确。
3. 范围修改：筛选变化触发 `get-sku-props`；分组提示与切换正确（默认最大组）；切换分组后属性选择器与交集值随之变化；其他分组行显示「结构不同，将跳过」；未选规格禁止预览；组合数提示正确；修改内容变更清空预览；定时时间校验生效。
4. 列表修改：按页拉取 `saleProps`；无 schema 行禁用新增并可重试；弹窗按商品属性动态渲染；重复组合被拦截；保存/批量保存 payload 为名称组合（无 vid）。
5. 明细与记录：三 Tab 分页、恢复/重试触发 `task-created` 后进度轮询、取消 pending 任务、`activeCount` 定时刷新。
6. 异常：`get-sku-props`/`preview` 失败时页面可继续操作且提示清晰，不重复弹窗。
