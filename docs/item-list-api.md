# 商品管理 - 商品列表 后端接口需求

> 前端页面：`/item/list`（顶部菜单 → 商品管理 → 商品列表），代码 `src/views/item/List.vue`，接口封装 `src/api/item.js`。
> 本文档列出前端当前实际调用的接口与所需字段，后端按此实现即可联调。
> 商品管理目录下另有「定时上下架」（复用已有 `/timing-list-delist` 功能）和「批量导出商品」（页面占位，接口后续再议），本次只需实现商品列表相关接口。

## 一、通用约定

- 路由前缀：`/api/v1/item`
- 统一响应结构（与现有 Go 接口一致，前端取 `response.data.data`）：

```json
{
  "code": 0,
  "msg": "",
  "data": {}
}
```

- `code = 0` 表示成功，非 0 时前端直接展示 `msg`。
- 字段命名使用 camelCase（Go struct 显式写 json tag）。
- 分页 `page` 从 1 开始；`pageSize` 前端默认 20，可选 20 / 50 / 100。
- 时间字段统一为字符串 `YYYY-MM-DD HH:mm:ss`，无值返回空字符串 `""`。
- 金额单位「元」，返回 number（两位小数），前端负责格式化展示。

***

## 二、页面结构与数据需求（对应截图）

| 页面区域    | 前端展示                                  | 数据来源                                     |
| ------- | ------------------------------------- | ---------------------------------------- |
| 状态页签    | 出售中(3) / 仓库中(10) / 已售完(4)             | 列表接口 `counts`（三态总数）                      |
| 更新数据    | 右上角「更新数据」                             | `refresh` 接口（触发淘宝同步后刷新列表）                |
| 店铺分类筛选  | 多选树（cid）                              | 复用现有接口 `/api/item/sellercats-list-get`   |
| 文本筛选    | 商品标题、商品编码、SKU编码、商品ID、货号款号             | 列表接口入参（每个字段带匹配模式）                        |
| 区间筛选    | 商品价格（最低~最高）、商品库存（最低~最高）               | 列表接口入参                                   |
| 排序      | 价格、库存、销量、时间（=下架时间）                    | 列表接口 `sort` / `order`                    |
| 商品信息列   | 主图、标题、商品ID、商家编码、SKU 数量、分享              | 见 `rows` 字段表                             |
| 价格/库存/销量 | ¥159.00、库存 5000、销量 110                 | 见 `rows` 字段表                             |
| 运费/时效列  | 「按体积 / 系统模板:商家默认模板」+「48小时内发货」         | 见 `rows` 字段表                             |
| 时间列     | 创建 / 修改 / 上架 / 下架 四个时间                | 见 `rows` 字段表                             |
| 行操作     | 编辑（跳淘宝商品页）、下架/上架、更多（复制ID/链接、定时上下架）    | 上下架复用批量接口                                |
| 批量操作    | 批量上架、批量下架；导出商品跳转「批量导出商品」页；批量修改跳已有页面 | 批量接口                                     |

***

## 三、接口清单

### 1. 商品列表

```
POST /api/v1/item/list
```

**请求体**

```json
{
  "status": "onsale",
  "shopCategory": [123456, 789012],
  "title": "人参",
  "titleMode": "fuzzy",
  "itemCode": "SP001",
  "itemCodeMode": "exact",
  "skuCode": "",
  "skuCodeMode": "fuzzy",
  "numIid": "1080807908553",
  "numIidMode": "exact",
  "artNo": "",
  "artNoMode": "fuzzy",
  "priceMin": 10,
  "priceMax": 200,
  "stockMin": null,
  "stockMax": null,
  "sort": "delistTime",
  "order": "asc",
  "page": 1,
  "pageSize": 20
}
```

| 字段            | 类型        | 必填 | 说明                                                    |
| ------------- | --------- | -- | ----------------------------------------------------- |
| `status`      | string    | 是  | 状态页签：`onsale` 出售中 / `instock` 仓库中 / `soldout` 已售完    |
| `shopCategory` | int[]    | 否  | 店铺分类 cid 数组，空数组表示全部                                   |
| `title`       | string    | 否  | 商品标题关键字                                               |
| `titleMode`   | string    | 否  | `fuzzy` 模糊（默认）/ `exact` 精确                           |
| `itemCode`    | string    | 否  | 商品编码（商品商家编码，对应 `outer_id`）                            |
| `itemCodeMode` | string   | 否  | `exact` 精确（默认）/ `fuzzy` 模糊                           |
| `skuCode`     | string    | 否  | SKU 编码（`skus[].outer_id`）                            |
| `skuCodeMode` | string    | 否  | `fuzzy` 模糊（默认）/ `exact` 精确                           |
| `numIid`      | string    | 否  | 商品ID，支持多个用英文逗号分隔（如 `"123,456"`）                       |
| `numIidMode`  | string    | 否  | `exact` 精确（默认）                                        |
| `artNo`       | string    | 否  | 货号/款号                                                 |
| `artNoMode`   | string    | 否  | `fuzzy` 模糊（默认）/ `exact` 精确                           |
| `priceMin`    | number    | 否  | 价格下限，null 表示不限                                        |
| `priceMax`    | number    | 否  | 价格上限，null 表示不限                                        |
| `stockMin`    | int       | 否  | 库存下限，null 表示不限                                        |
| `stockMax`    | int       | 否  | 库存上限，null 表示不限                                        |
| `sort`        | string    | 否  | 排序字段：空串 = 默认排序；`price` / `quantity` / `soldQuantity` / `delistTime` |
| `order`       | string    | 否  | `asc` / `desc`，`sort` 为空时忽略                            |
| `page`        | int       | 是  | 页码，从 1 开始                                             |
| `pageSize`    | int       | 是  | 每页条数，默认 20                                            |

> 匹配模式说明：前端的「单 / 模糊 / 精准」按钮最终只会传 `fuzzy` 或 `exact`，「单」等价于 `exact`（单值精确匹配）。

**响应 data**

```json
{
  "rows": [
    {
      "numIid": "1080807908553",
      "title": "人参鹿鞭丸玛咖片牡蛎肽补精强肾调理官方正品海参肉苁蓉丸",
      "picUrl": "https://img.alicdn.com/imgextra/i1/xxx/O1CN01xxx.jpg",
      "outerId": "",
      "itemCode": "",
      "artNo": "",
      "price": 159,
      "quantity": 5000,
      "soldQuantity": 110,
      "skuCount": 5,
      "freightTemplateName": "按体积",
      "deliveryTimeDesc": "48小时内发货",
      "approveStatus": "onsale",
      "created": "2026-08-31 16:37:45",
      "modified": "2026-12-07 19:15:19",
      "listTime": "2026-12-07 14:01:18",
      "delistTime": "2026-12-14 14:01:18"
    }
  ],
  "total": 3,
  "counts": {
    "onsale": 3,
    "instock": 10,
    "soldout": 4
  }
}
```

**`rows` 字段说明**

| 字段                    | 类型       | 示例                                   | 说明                                            |
| --------------------- | -------- | ------------------------------------ | --------------------------------------------- |
| `numIid`              | string   | `"1080807908553"`                    | 商品ID（字符串，避免精度丢失）                              |
| `title`               | string   | `"人参鹿鞭丸..."`                        | 商品标题，前端最多显示 2 行                               |
| `picUrl`              | string   | `"https://img.alicdn.com/..."`       | 商品主图 URL，空串时前端显示占位图                           |
| `outerId`             | string   | `""` / `"SP001"`                     | 商品商家编码，空串时前端显示「未设置商家编码」                       |
| `itemCode`            | string   | `"SP001"`                            | 商品编码（缺省可与 `outerId` 相同），当前仅用于展示/后续扩展           |
| `artNo`               | string   | `""`                                 | 货号/款号                                         |
| `price`               | number   | `159`                                | 商品售价（元），前端格式化为 `¥ 159.00`                     |
| `quantity`            | int      | `5000`                               | 商品总库存（有 SKU 时为 SKU 库存之和）                       |
| `soldQuantity`        | int      | `110`                                | 销量（建议取近 30 天销量，取不到时返回 0）                      |
| `skuCount`            | int      | `5`                                  | SKU 数量，无 SKU 商品返回 0                            |
| `freightTemplateName` | string   | `"按体积"` / `"系统模板:商家默认模板"`            | 运费模板名称（第一行）                                   |
| `deliveryTimeDesc`    | string   | `"48小时内发货"`                         | 发货时效文案（第二行），无则返回空串                            |
| `approveStatus`       | string   | `"onsale"`                           | 商品状态：`onsale` / `instock` / `soldout`（已售完=出售中且库存为 0） |
| `created`             | string   | `"2026-08-31 16:37:45"`              | 创建时间                                          |
| `modified`            | string   | `"2026-12-07 19:15:19"`              | 修改时间                                          |
| `listTime`            | string   | `"2026-12-07 14:01:18"`              | 上架时间，未上架返回空串                                  |
| `delistTime`          | string   | `"2026-12-14 14:01:18"`              | 下架时间，未上架返回空串                                  |

**`counts` 说明**

- 返回三个状态各自的总数，用于页签上的 `(N)`。
- `counts` 忽略 `status` 条件，但其余筛选条件（分类、标题、价格、库存等）照常生效。

***

### 2. 更新数据

```
POST /api/v1/item/refresh
```

**请求体**

```json
{}
```

**响应 data**

```json
{
  "synced": 123
}
```

| 字段       | 类型  | 说明                         |
| -------- | --- | -------------------------- |
| `synced` | int | 本次从淘宝同步的商品数量（前端不强制使用，可返回 0） |

说明：前端点击「更新数据」后调用，请求结束即重新拉取列表；若同步耗时较长，请保证接口返回前完成同步，避免用户看到旧数据。

***

### 3. 批量上架 / 下架

```
POST /api/v1/item/batch-list-delist
```

**请求体**

```json
{
  "numIids": ["1080807908553", "1093693531266"],
  "action": "delist"
}
```

| 字段        | 类型       | 必填 | 说明                                |
| --------- | -------- | -- | --------------------------------- |
| `numIids` | string[] | 是  | 商品ID 数组（单行操作时也传长度为 1 的数组）         |
| `action`  | string   | 是  | `list` 上架 / `delist` 下架           |

**响应 data**

```json
{
  "successCount": 2,
  "failCount": 0,
  "failList": []
}
```

| 字段            | 类型     | 说明                              |
| ------------- | ------ | ------------------------------- |
| `successCount` | int    | 成功数量                            |
| `failCount`    | int    | 失败数量                            |
| `failList`     | array  | 失败明细，前端仅用于数量提示，可为空数组            |
| `failList[].numIid` | string | 失败商品ID                        |
| `failList[].msg`    | string | 失败原因                          |

***

### 4. 店铺分类（复用现有接口，无需新增）

```
POST /api/item/sellercats-list-get
请求体：{ "with_root": 1, "v": 1 }
```

- 与「商品选择」弹窗（`src/components/ItemsSelect.vue`）使用同一接口。
- 返回结构沿用现有 `el-tree-select` 使用的 `label` / `value` / `children` 字段，前端不作调整。

***

## 四、字段取值与淘宝侧来源建议

商品基础数据优先取本地同步表（`taobao_item` 等已有表），缺字段再调用淘宝接口补充：

| 字段                          | 建议来源                                                                  |
| --------------------------- | --------------------------------------------------------------------- |
| `numIid` / `title` / `picUrl` / `outerId` / `price` / `quantity` / `approveStatus` | 本地商品表（现有同步逻辑已覆盖）                                    |
| `created` / `modified` / `listTime` / `delistTime` | 淘宝 `taobao.item.get` 的 `created` / `modified` / `list_time` / `delist_time`，同步入库后直接返回 |
| `skuCount`                  | `skus` 数量（本地 SKU 表 count）                                             |
| `soldQuantity`              | 淘宝 `taobao.item.get` 的 `volume`（近 30 天销量）；取不到时按订单表统计或返回 0             |
| `freightTemplateName`       | 商品运费模板名称；未单独设置时返回「系统模板:商家默认模板」                                        |
| `deliveryTimeDesc`          | 商品承诺发货时效（如「48小时内发货」），取不到返回空串                                         |
| `artNo`                     | 类目属性中的「货号」，无则返回空串                                                     |

***

## 五、联调备注

1. 商品编码筛选对应商品维度 `outer_id`，SKU编码筛选对应 `skus[].outer_id`，两者可能同时传，需 AND 关系。
2. `numIid` 筛选支持逗号分隔多值（`"123,456"`），多值时忽略 `numIidMode` 按精确匹配。
3. 区间条件为闭区间；`priceMin > priceMax` 或 `stockMin > stockMax` 时前端不拦截，后端可返回空列表。
4. 排序：`sort` 为字段名、`order` 为 `asc/desc`；`sort` 为空时按后端默认排序（建议 `delistTime asc`）。
5. 「导出商品」按钮当前跳转「批量导出商品」占位页，本期不涉及导出接口；「批量修改」跳转已有批量修改页面，所选商品不回传（后续需要再补）。
