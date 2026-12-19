# AI 客服知识库文档批量上传对接计划（前端方案）

## 0. 结论

**只改 Vue 端，不改 Go，也不改 Python。**

本仓库规则明确「只改前端，不要动后端代码」，且现有 Go 网关与 Python 服务已经具备批量上传所需的全部能力：

- `POST /api/v1/ai/knowledge/documents` 单次处理一个文件、生成独立 job（[ai_handler.go](file:///d:/Dev/Workspace/go/taoboss-go/internal/handler/ai_handler.go#L180-L228)）。
- Go 每次上传自动生成新的 `Idempotency-Key`（[ai_knowledge_service.go](file:///d:/Dev/Workspace/go/taoboss-go/internal/service/ai_knowledge_service.go#L36)），前端不参与也不需要传该请求头。
- `GET /api/v1/ai/knowledge/jobs/:job_id`、`GET /api/v1/ai/knowledge/documents`、`DELETE /api/v1/ai/knowledge/documents` 均已存在（[router.go](file:///d:/Dev/Workspace/go/taoboss-go/internal/router/router.go#L307-L313)）。
- Python worker 本身逐任务串行索引，增加 Go 批量转发接口不会提升索引并发度，只会增加多文件部分失败、事务边界与重名冲突的处理成本。

因此推荐：**Vue 端把现有的单文件上传弹窗改造成「多选 + 本地队列 + 并发上传池 + 逐文件轮询」**，对每个文件重复调用现有单文件接口。`src/api/ai.js` 现有 `uploadKnowledgeDocument`、`getKnowledgeJob`、`listKnowledgeDocuments`、`deleteKnowledgeDocument` 已满足调用需要，**本次无需修改 API 层**。

> 注意：粘贴方案中提到的 `/api/admin/knowledge/*` 路径与实际项目不符，实际前缀为 `/api/v1/ai`；其「前端传 `Idempotency-Key`」也不适用于本项目（Go 服务端自行生成 UUID，不读取前端该头）。

## 1. 现状分析

- 已存在管理员专用页面 [KnowledgeBase.vue](file:///d:/Dev/Workspace/taoboss-vue/src/views/admin/KnowledgeBase.vue)，已实现：JWT 管理员校验、文档列表/删除、弹窗内单文件拖拽上传、单任务卡片、3 秒轮询、失败重传、轮询异常「重试查询」。
- 路由 `/admin/knowledge` 已在 [router.js](file:///d:/Dev/Workspace/taoboss-vue/src/router.js#L178-L183) 注册。
- API 封装在 [ai.js](file:///d:/Dev/Workspace/taoboss-vue/src/api/ai.js#L104-L131)：`aiRequest` 已支持 `FormData`，错误统一取后端 `msg`（`AiApiError.message`）。
- 当前上传弹窗只支持单文件：`el-upload` 未开启 `multiple`，页面只有一份 `selectedFile` / `job` 状态，`busy` 时整个上传区禁用。
- 后端约束（Go 网关已映射为中文 `msg`）：
  - 仅 `.md` / `.txt`，UTF-8，单文件 ≤ 10MB；
  - 上传后任务状态 `queued` / `indexing` / `indexed` / `failed`；
  - 同一 `source`（`uploads/{basename}`）在 `queued`/`indexing` 期间再次上传返回 `409`「该文件名文档正在处理中或上传冲突，请稍后重试」；
  - 索引完成后同名文件再次上传会替换旧 chunks；
  - 列表接口无分页，返回 `{ documents: [...] }`。

## 2. 方案设计

### 2.1 涉及文件

| 操作 | 文件 | 说明 |
| --- | --- | --- |
| 修改 | `src/views/admin/KnowledgeBase.vue` | 上传弹窗改为多选队列：校验、并发上传、逐文件轮询、汇总、重试/移除 |
| 不改 | `src/api/ai.js` | 现有单文件接口已够用 |
| 不改 | `src/router.js` | 路由已存在 |
| 不改 | 任何 Go / Python 代码 | 遵守仓库规则 |

### 2.2 队列数据模型

每个文件对应一条独立的响应式记录（`queue` ref 数组，元素用 `reactive` 或整体替换保证更新）：

```js
// uid: 前端唯一标识（自增或 crypto.randomUUID）
// file: 原始 File 对象（重试上传用）
// filename: file.name
// size: file.size
// status:
//   'rejected'  本地校验未通过（不进入上传）
//   'pending'   校验通过，等待上传槽位
//   'uploading' 上传请求进行中
//   'queued'    任务已创建，等待处理
//   'indexing'  正在入库
//   'indexed'   入库成功
//   'failed'    上传失败或任务 failed
// jobId, chunks, error, pollError
// pollTimer, pollSeq（每条独立，用于卸载/移除时清理与丢弃过期响应）
```

- 终态：`indexed`、`failed`、`rejected`。
- 处理中：`pending`、`uploading`、`queued`、`indexing`。
- 汇总计算（弹窗顶部）：总数、上传中（`pending`+`uploading`）、处理中（`queued`+`indexing`）、成功（`indexed`）、失败（`failed`+`rejected`）。

### 2.3 文件选择与本地校验

- `el-upload` 改为开启 `multiple`，保留 `drag`、`accept=".md,.txt"`、`:auto-upload="false"`、`:show-file-list="false"`，去掉整区 `:disabled="busy"`（多文件场景允许继续选择，只要总数未超上限）。
- Element Plus 多选时 `on-change` 会逐文件触发。实现上用一个临时 `selectedBuffer` 收集，`setTimeout(flushSelected, 0)` 合并后统一处理，再 `clearFiles()`，确保同一批能完成重名检查和总数限制。

`flushSelected` 规则（按顺序逐文件校验，单文件失败只影响自己）：

| 校验项 | 规则 | 失败文案 |
| --- | --- | --- |
| 单次数量 | 本次选择 ≤ 20 个，超出部分标记 `rejected` | 单次最多选择 20 个文件 |
| 扩展名 | 小写后 `.md` / `.txt` | 仅支持 .md 和 .txt 文件 |
| 大小 | `> 10MB` | 文件大小不能超过 10MB |
| 空文件 | `size === 0` | 文件内容无效：请确认为非空 UTF-8 文本 |
| 批内重名 | 与本次选择、队列中已有条目文件名完全相同 | 同一批次存在重名文件（{filename}） |
| 处理中同名 | 队列中存在同文件名且状态为 `pending`/`uploading`/`queued`/`indexing` | 该文件名正在处理中，请稍后重试 |

- 非法文件以 `rejected` 行展示在表格中（可移除），不阻塞同批合法文件。
- 合法文件追加为 `pending`，随后调用调度器 `pumpQueue()`。
- UTF-8 合法性不由前端判断，由后端返回 `422` → `msg`「文件内容无效：请确认为非空 UTF-8 文本」，落在该行 `error`。

### 2.4 并发上传池

- 常量 `MAX_CONCURRENCY = 3`。
- 维护 `activeUploads` 计数与 `abortControllers`（按 `uid` 存 `AbortController`）。
- `pumpQueue()`：当 `activeUploads < MAX_CONCURRENCY` 时，从 `queue` 中按顺序取 `pending` 条目，置为 `uploading`，调用 `uploadKnowledgeDocument(item.file, { signal })`，`activeUploads++`；每个请求 `finally` 中 `activeUploads--` 并再次 `pumpQueue()`。
- 上传成功：
  - 记录 `jobId = data.id`、`chunks`、`error` 清空；
  - 若 `data.status` 为 `indexed`/`failed` 直接按终态处理（`failed` 取 `data.error`）；
  - 否则更新为 `data.status`（`queued`/`indexing`），并为该条目启动独立轮询 `startItemPolling(item)`。
- 上传失败：
  - 忽略 `AbortError`（弹窗关闭/移除导致）与已失效条目；
  - `401` / `403`：该条 `failed`，并把所有仍为 `pending` 的条目一并置为 `failed`，文案取 `err.message`（分别提示重新登录 / 仅管理员可访问），不再继续调度，避免无意义请求；
  - 其他错误（400/404/409/413/415/422/5xx/网络异常）：该条 `failed`，`error = err.message || '上传失败，请稍后重试'`，其余条目继续。
- **不做自动重试**：Go 每次请求生成新 `Idempotency-Key`，若首次请求实际已成功但响应超时，自动重试会产生重复任务，因此只提供手动「重试」。

### 2.5 逐文件独立轮询

- `POLL_INTERVAL = 3000`（沿用现有常量）。
- 每条维护自己的 `pollTimer` 与 `pollSeq`；`setTimeout` 递归，上一次请求返回后再安排下一次。
- `startItemPolling(item)`：
  - 停止该条旧定时器，`pollSeq++`；
  - 每 3 秒 `getKnowledgeJob(item.jobId, { signal })`；
  - 成功：按最新 `job` 更新 `status`、`chunks`、`error`，清空 `pollError`；命中 `indexed`/`failed` 停止该条轮询；`indexed` 触发文档列表防抖刷新；
  - 失败（非 `AbortError`）：停止该条轮询，记录 `pollError = err.message`，**保留原状态不改为 `failed`**，行内提供「重试查询」按钮，点击后清空 `pollError` 重新 `startItemPolling`。
- 弹窗关闭 / 组件卸载：遍历 `queue` 清除所有 `pollTimer`、递增全部 `pollSeq`、`abort` 所有控制器，保证无残留定时器与在途请求。

### 2.6 页面 UI（弹窗内）

弹窗宽度由 `560px` 调整为 `760px`，保留说明文案与拖拽区，下方替换原单任务卡片为：

1. **汇总条**：`共 N 个 · 上传中 a · 处理中 b · 成功 c · 失败 d`（紧凑一行）。
2. **队列表格**（`el-table`，`max-height: 360` 滚动）列：
   - 文件名（`show-overflow-tooltip`，`min-width: 200`）
   - 大小（格式化为 KB/MB）
   - 状态（`el-tag` + loading 图标：校验未通过 danger、待上传/上传中/排队中/索引中 warning/processing、已入库 success、失败 danger）
   - 说明/错误（`error` 或 `pollError` 或「入库成功，共切分 N 个片段」，超长换行）
   - 操作（`fixed="right"`，`width: 140`）：
     - `failed`：`重试`
     - 有 `pollError` 且 `jobId` 存在：`重试查询`
     - 非 `pending`/`uploading` 的行：`移除`
3. **底部操作**：`全部重试`（仅当存在 `failed` 且没有 `pending`/`uploading` 时可用，逐个置回 `pending` 并 `pumpQueue()`）、`关闭`。

- 「移除」：先清除该条定时器、递增 `pollSeq`、中止其在途请求，再从队列删除。若该条仍处于 `queued`/`indexing`，仅停止前端追踪，不删除服务端任务；移除按钮对 `uploading`/`pending` 隐藏或禁用，避免误解为取消服务端任务。
- 「重试」：清空 `jobId`/`chunks`/`error`/`pollError`，状态置回 `pending`，由调度器重新上传（新请求、新服务端幂等键）。
- `rejected` 行无「重试」，只能「移除」。

### 2.7 文档列表刷新

- 新增 `scheduleRefreshDocuments()`：`setTimeout` 防抖 500ms 调用现有 `loadDocuments()`，避免多个文件同时完成时连续请求。
- 触发时机：任一条目变为 `indexed` 时；弹窗关闭且队列中曾有过上传尝试时。
- 现有文档列表、删除、分页缺失等逻辑保持不变。

### 2.8 弹窗关闭行为

- 若存在 `uploading`/`pending`/`queued`/`indexing` 条目，点击「关闭」或右上角 X 时先 `ElMessageBox.confirm('仍有任务正在上传或处理，关闭后将停止状态刷新，是否继续？')`，确认后再关闭；无处理中任务直接关闭。
- `handleDialogClosed`：停止所有轮询、中止全部在途请求、清空 `queue`、`clearFiles()`，并按 2.7 刷新文档列表。
- 移除原有的单任务状态变量（`selectedFile`、`job`、`uploading`、`polling`、`pollError`、全局 `pollTimer`/`requestSeq`/`controller`），由队列模型替代。

### 2.9 保持不变的部分

- 管理员校验 `resolveIsAdmin()` 与 `el-result` 非管理员提示不变。
- 页面路由、页头、文档列表卡片、删除确认与删除逻辑不变。
- 错误提示继续直接展示 `err.message`（后端 `msg`），不自行拼接技术细节。
- 不新增 `Idempotency-Key`、不传 `tenant_id`。

## 3. 假设与决策

- 单次选择上限 20 个、上传并发 3：按粘贴方案建议值实现，均为页面内常量，便于后续调整。
- 重名判断使用**精确文件名**比较（与后端 `uploads/{filename}` 规则一致）；跨用户/历史遗留同名冲突由后端 `409` + `msg` 兜底。
- 校验失败（`rejected`）与上传/任务失败（`failed`）在 UI 上分开展示，只有 `failed` 参与「全部重试」。
- 轮询失败不等同于任务失败，保留原状态并提供「重试查询」，与现页面行为一致。
- 关闭弹窗不取消服务端已创建的任务，仅停止前端轮询；列表刷新后仍可看到对应文档状态。
- 不引入前端单元测试框架（项目无测试依赖），以 `npm run build` + 手工联调验收。

## 4. 验证步骤

1. `npm run build` 通过，无编译/语法错误。
2. 管理员进入 `/admin/knowledge` → 打开「上传文档」弹窗 → 一次选择 3 个合法 `.md`/`.txt`：Network 出现 3 个 `POST /api/v1/ai/knowledge/documents`，`multipart/form-data` 仅含 `file` 字段、无 `tenant_id` / `Idempotency-Key`；同时最多 3 个上传请求并发。
3. 每个文件各自进入 `queued` → `indexing` → `indexed`，约每 3 秒一次 `GET /api/v1/ai/knowledge/jobs/{job_id}`；全部成功后表格展示切片数、汇总正确、文档列表自动刷新且出现对应文档。
4. 混合选择：合法文件 + `.pdf` + 空文件 + 超 10MB 文件 + 同批同名文件：非法项显示在表格中为「校验未通过」并带失败原因，合法项正常上传；处理中同名文件再次选择被本地拦截并提示。
5. 单次选择超过 20 个文件：超出部分提示「单次最多选择 20 个文件」。
6. 构造某文件后端返回 `409` / `422` / `500`：该行显示后端 `msg`，其余文件不受影响；点击该行「重试」重新发起上传并生成新任务。
7. 模拟 `401`/`403`：当前行及所有 `pending` 行标记失败并展示后端 `msg`，不再继续上传。
8. 模拟轮询接口异常：该行保留原状态、显示错误与「重试查询」，点击后恢复轮询，不误判为失败。
9. 任务处理中点击关闭：弹出确认；确认后无任何残留定时器/在途请求（Network 不再有轮询），重新打开弹窗队列为空且文档列表已刷新。
10. 非管理员访问 `/admin/knowledge`：仍只显示「仅管理员可访问」，不发起任何知识库请求。
