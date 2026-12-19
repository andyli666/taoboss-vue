# AI 客服知识库文档上传管理页前端对接计划

## 1. 目标与范围

在 `src/views/admin/` 下新增**管理员专用**的知识库文档管理页面，并注册独立后台路由，接入 Go BFF 的知识库文档上传与入库任务轮询接口：

- **该功能只面向管理员，不是普通用户功能**：不放入 AI 客服抽屉，不在用户菜单/TopMenu 中暴露入口；页面位于 `views/admin/`，路由为 `/admin/knowledge`，由管理员直接访问。
- 页面展示上传区，支持选择/拖拽 `.md`、`.txt` 文件（UTF-8，非空，最大 10MB）上传到 `POST /api/v1/ai/knowledge/documents`。
- 上传成功后保存任务 `id`，每 2.5 秒轮询 `GET /api/v1/ai/knowledge/jobs/{job_id}`，直到状态变为 `indexed` 或 `failed`。
- `indexed` 展示成功与切片数 `chunks`；`failed` 展示后端 `error` 文案并提供「重新上传」按钮。
- 统一展示后端返回的 `msg` 错误提示（400/401/403/404/409/413/415/500/502/503）。
- **仅改前端，不改任何后端代码**；不传 `tenant_id`，不传 `Idempotency-Key`，JWT 继续读取 `localStorage.token` 并携带 `Authorization: Bearer <token>`。

## 2. 现状分析

- 现有管理员页面位于 `src/views/admin/`，包括 [UsageStats.vue](file:///d:/Dev/Workspace/taoboss-vue/src/views/admin/UsageStats.vue) 与 [PageViewStats.vue](file:///d:/Dev/Workspace/taoboss-vue/src/views/admin/PageViewStats.vue)，均通过 [router.js](file:///d:/Dev/Workspace/taoboss-vue/src/router.js#L166-L177) 注册为独立路由（`/admin/usage-stats`、`/admin/page-views`），`meta` 设置 `title` 与 `hideAside: true`，页面自身采用 `.xxx-page` 布局（`padding: 20px`、`background: #f5f7fa`、`min-height: 100vh`、卡片圆角 `12px`）。
- 当前 [router.js](file:///d:/Dev/Workspace/taoboss-vue/src/router.js) 没有知识库相关路由，`views/admin/` 下也没有知识库页面。
- [ai.js](file:///d:/Dev/Workspace/taoboss-vue/src/api/ai.js) 已封装 `aiRequest`、`getAuthHeaders`、`parseErrorResponse` 与 `AiApiError`：
  - `getAuthHeaders` 自动从 `localStorage.token` 注入 `Authorization: Bearer <token>`。
  - `parseErrorResponse` 优先取响应 JSON 的 `msg`，可满足知识库接口错误提示需求。
  - 当前 `aiRequest` 只要传了 `body` 就会设置 `Content-Type: application/json` 并 `JSON.stringify`，**不支持 `FormData`**，需要扩展。
- Go 路由 [router.go](file:///d:/Dev/Workspace/go/taoboss-go/internal/router/router.go#L306-L312) 已提供 `POST /api/v1/ai/knowledge/documents` 与 `GET /api/v1/ai/knowledge/jobs/:job_id`，均挂了 `AdminOnly()`；实现见 [ai_handler.go](file:///d:/Dev/Workspace/go/taoboss-go/internal/handler/ai_handler.go#L178-L293)。
- 前端登录用户信息存于 `localStorage.user`；Go 登录响应的 `user` 含 `role` 字段，同时 JWT Claims 也包含 `role`。当前老登录流程返回的 `user` 可能没有 `role`，因此管理员判断需优先解析 JWT payload 的 `role`，再回退 `user.role`。
- 项目使用 Vue 3 `<script setup>` + Element Plus，`el-card`、`el-upload`、`el-result`、`el-icon`、`ElMessage` 均可直接使用；后台页面主色沿用项目 `#0089FA`。

## 3. 技术方案与关键决策

### 3.1 扩展 AI API 模块

修改 [src/api/ai.js](file:///d:/Dev/Workspace/taoboss-vue/src/api/ai.js)：

1. **`aiRequest` 支持 `FormData`**
   - 当 `body instanceof FormData` 时，直接 `init.body = body`，**不设置 `Content-Type`**（由浏览器自动生成带 boundary 的 `multipart/form-data`）。
   - 其他 `body` 保持现有 JSON 序列化逻辑不变，不影响已有会话/聊天接口。

2. **新增 `uploadKnowledgeDocument(file, { signal } = {})`**
   - 构造 `FormData`，仅追加字段 `file`：`form.append('file', file)`。
   - 调用 `aiRequest('/knowledge/documents', { method: 'POST', body: form, signal })`。
   - 不追加 `tenant_id`，不设置 `Idempotency-Key`。

3. **新增 `getKnowledgeJob(jobId, { signal } = {})`**
   - 调用 `aiRequest(`/knowledge/jobs/${encodeURIComponent(jobId)}`, { signal })`。

4. 错误处理复用现有 `parseErrorResponse` / `AiApiError`：非 2xx 或 `code !== 0` 时抛出带 `message`（后端 `msg`）、`status`、`code` 的错误，页面直接展示 `err.message`。

### 3.2 新增管理员专用页面

新建 `src/views/admin/KnowledgeBase.vue`，结构参照现有 admin 页面：

- 页面根容器 `.knowledge-page`（`padding: 20px; background: #f5f7fa; min-height: 100vh`）。
- 页头 `.page-header`：标题「知识库文档管理」，说明「上传 .md / .txt 文档到 AI 客服知识库，系统自动切片并入库（仅管理员）」。
- 主体使用 `el-card`（圆角 12px，`shadow="never"`），宽度限制在约 `720px`（或 `max-width: 720px`），包含：
  1. **上传说明**：支持 `.md` / `.txt`，UTF-8 编码，单文件不超过 10MB。
  2. **上传区域**：`el-upload` 拖拽上传，配置：
     - `drag`
     - `accept=".md,.txt"`
     - `:auto-upload="false"`
     - `:show-file-list="false"`
     - `:disabled="busy"`
     - `:on-change="handleFileChange"`
     - 拖拽/点击选择文件后立即触发校验并上传，无需再点「开始上传」。
     - 处理完一次选择后调用 `clearFiles()`，保证同一个文件失败后可再次选择。
  3. **任务状态卡片**（存在上传中或当前任务时展示）：
     - 上传中：展示文件名 + loading + 「上传中...」。
     - `queued`：展示文件名 + loading + 「排队中，等待处理...」。
     - `indexing`：展示文件名 + loading + 「正在入库，请稍候...」。
     - `indexed`：成功样式，展示文件名 + 「入库成功，共切分 N 个片段」（`chunks`，缺省为 0）。
     - `failed`：失败样式，展示文件名 + 后端 `job.error`（无则兜底「入库失败，请重新上传」）+ 「重新上传」按钮。
     - 轮询请求异常：在任务卡片内展示错误文案（`err.message`）与「重试查询」按钮，不把任务误判为 `failed`。

**管理员访问控制（仅管理员可用）：**

- 页面内新增 `resolveIsAdmin()`：
  1. 读取 `localStorage.getItem('token')`，按 JWT 三段式取第二段 payload，做 base64url 解码（补齐 `=`、`-`/`_` 替换）后解析 `role`；
  2. JWT 解析失败或无 `role` 时，回退解析 `localStorage.user` 的 `role`；
  3. 仅当 `role === 'admin'` 返回 `true`，其余返回 `false`。
- 页面加载时计算 `isAdmin`；**非管理员不展示上传界面、不调用任何知识库接口**，仅展示 `el-result` 提示「仅管理员可访问」。
- 后端 `AdminOnly()` 仍是最终权限边界；即使绕过前端直接访问接口，也会返回 403，页面按 `err.message` 展示「仅管理员可访问」。
- 不在 [AiChat/index.vue](file:///d:/Dev/Workspace/taoboss-vue/src/components/AiChat/index.vue)、[TopMenu/index.vue](file:///d:/Dev/Workspace/taoboss-vue/src/components/TopMenu/index.vue) 中增加任何入口或修改，避免普通用户看到该功能。

### 3.3 页面状态与文件校验

**状态变量：**

- `isAdmin`：是否管理员（页面加载时解析）。
- `uploadRef`：`el-upload` 实例引用。
- `selectedFile`：最近一次选择的原始 `File`，用于失败后「重新上传」。
- `job`：当前任务对象（`id`、`source`、`filename`、`status`、`chunks`、`error` 等）。
- `uploading`：上传请求进行中。
- `polling`：轮询进行中。
- `pollError`：轮询异常文案。
- `pollTimer`：轮询定时器；`requestSeq`：请求序号，用于丢弃过期响应；`controller`：当前请求的 `AbortController`。

**计算状态：**

- `busy = computed(() => uploading.value || ['queued', 'indexing'].includes(job.value?.status))`。
- `statusText`：按 `queued`/`indexing`/`indexed`/`failed` 映射中文文案。
- 任务处理中（`busy`）禁用上传区域和「重新上传」，避免同名文件 409；`indexed`、`failed` 或空闲时允许继续上传新文件。

**文件校验 `validateFile(file)`：**

- 文件名转小写后必须以 `.md` 或 `.txt` 结尾，否则提示「仅支持 .md 和 .txt 文件」。
- `file.size > 10 * 1024 * 1024` 时提示「文件大小不能超过 10MB」。
- `file.size === 0` 时提示「文件内容无效：请确认为非空 UTF-8 文本」。
- UTF-8 合法性等后端校验保留给 Go/Python，错误文案直接取后端 `msg`。

### 3.4 上传与失败重传流程

`handleFileChange(uploadFile)`：

1. 取 `uploadFile.raw`，调用 `validateFile`；校验不通过 `ElMessage.error` 并 `clearFiles()` 返回。
2. 调用 `uploadKnowledgeFile(file)`：
   - 先停止旧轮询、递增 `requestSeq`、清空旧 `job` 与 `pollError`。
   - 记录 `selectedFile = file`，置 `uploading = true`。
   - 成功：保存返回的 `job`；若 `job.status` 不是终态且 `job.id` 存在，启动轮询；若直接返回 `indexed`/`failed` 则按终态展示。
   - 失败：忽略 `AbortError` 与过期序号响应；其余 `ElMessage.error(err?.message || '上传失败，请稍后重试')`，恢复到可重新选择/上传状态。
   - `finally`：清理 `uploading` 与 `el-upload` 内部文件列表。

**失败重传**：`handleRetry()` 使用 `selectedFile` 再次调用上传接口，直接重新 POST（由 Go 每次生成新幂等键），无需前端传 `Idempotency-Key`；若文件不存在则回到空闲态让用户重新选择。

### 3.5 状态轮询

- 常量：`POLL_INTERVAL = 2500`（2~3 秒区间）；终态集合 `['indexed', 'failed']`。
- 使用递归 `setTimeout` 而非 `setInterval`，每次请求完成后再安排下一次，避免请求重叠。
- `startPolling(jobId)`：
  - 先清除已有定时器并置 `polling = true`。
  - 每 2500ms 调用 `getKnowledgeJob(jobId)`：
    - 校验请求序号，过期响应直接忽略；
    - 更新 `job`、清空 `pollError`；
    - 若状态为 `indexed`/`failed`，停止轮询；`indexed` 时 `ElMessage.success('知识库文档入库成功')`，`failed` 由卡片展示 `error`；
    - 非终态继续安排下一次轮询。
  - 轮询异常（非 `AbortError`）：停止定时器，记录 `pollError = err?.message || '查询任务状态失败'`，保留当前 `job`，等待用户点击「重试查询」。
- `retryPolling()`：清空 `pollError` 后重新调用 `startPolling(job.id)`。
- 页面卸载（`onBeforeUnmount`）时清除定时器、递增 `requestSeq` 使在途响应失效，并中止 `controller`。

### 3.6 路由注册

修改 [src/router.js](file:///d:/Dev/Workspace/taoboss-vue/src/router.js)，在现有 `/admin/page-views` 路由之后新增：

```js
{
    path: '/admin/knowledge',
    name: 'KnowledgeBase',
    component: () => import('./views/admin/KnowledgeBase.vue'),
    meta: { title: '知识库文档管理', hideAside: true }
}
```

- 不加入 `TopMenu` 菜单，不对普通用户展示入口。
- 不修改现有 `/admin/usage-stats`、`/admin/page-views` 路由与全局守卫逻辑。

### 3.7 样式

在 `KnowledgeBase.vue` 的 scoped 样式中沿用现有 admin 页面规范：

- 页面根容器、页头标题/描述样式与 `UsageStats.vue` / `PageViewStats.vue` 保持一致。
- 拖拽区使用 `:deep(.el-upload-dragger)` 调整圆角、虚线边框，悬浮边框使用 `#0089FA`。
- 任务卡片使用浅底色 + 边框区分状态：处理中 `#F0F7FF`/`#0089FA`，成功 `#f0f9eb`/`#67c23a`，失败 `#fef0f0`/`#f56c6c`。
- 文件名超长省略或换行，避免撑破卡片。

## 4. 涉及文件

| 操作 | 文件 | 说明 |
| --- | --- | --- |
| 修改 | `src/api/ai.js` | `aiRequest` 兼容 `FormData`；新增 `uploadKnowledgeDocument`、`getKnowledgeJob` |
| 新增 | `src/views/admin/KnowledgeBase.vue` | 管理员专用知识库文档上传页：权限校验、文件校验、上传、状态轮询、失败重传 |
| 修改 | `src/router.js` | 注册 `/admin/knowledge` 独立后台路由 |

不修改：后端代码、`vite.config.js`、`utils/request.js`、`src/components/AiChat/index.vue`、`src/components/TopMenu/index.vue`。

## 5. 假设与约定

- 该页面仅管理员使用，不放在 AI 客服抽屉中，不在用户导航/TopMenu 中暴露；管理员通过 `/admin/knowledge` 直接访问。
- 管理员身份以 JWT payload 的 `role === 'admin'` 为准，解析仅用于前端展示控制，不参与后端鉴权；解析失败时回退 `localStorage.user.role`；后端 `AdminOnly()` 返回 403 兜底。
- 上传成功响应 `data` 即任务对象，字段包含 `id`、`source`、`filename`、`status`、`chunks`、`error`、`created_at`、`updated_at`；轮询接口返回同结构。
- `status` 取值仅按契约处理 `queued`、`indexing`、`indexed`、`failed`；未知状态按处理中展示并继续轮询，直到命中终态或轮询出错。
- 前端不做 `Idempotency-Key` 管理，重新上传直接再次调用上传接口，由 Go 服务端生成新 UUID。
- 前端不传 `tenant_id`，由 Go 服务端固定取 `"default"`。
- 后端错误统一展示 `msg`；`failed` 任务展示 `error` 字段；均不自行拼接技术细节。
- 当前后端未提供文档列表/任务列表接口，页面只展示本次会话中最近一次上传任务的状态；刷新页面后不保留旧任务状态（不额外持久化 `job_id`）。

## 6. 验证步骤

1. 执行 `npm run build`，确认无编译/语法错误。
2. 管理员账号访问 `/admin/knowledge`，看到「知识库文档管理」页面与上传区域；确认 AI 客服抽屉及顶部菜单中没有任何知识库入口。
3. 非管理员账号访问 `/admin/knowledge`，页面展示「仅管理员可访问」且不发起任何知识库接口请求；直接调用接口仍返回 403，前端展示后端 `msg`。
4. 管理员选择/拖拽 `.md` 或 `.txt` 文件：
   - 浏览器 Network 中请求为 `POST /api/v1/ai/knowledge/documents`，`Content-Type` 为 `multipart/form-data; boundary=...`，表单仅有 `file` 字段，无 `tenant_id`、无 `Idempotency-Key`，请求头带 `Authorization: Bearer ...`。
   - 返回 `queued` 后每约 2.5 秒请求一次 `GET /api/v1/ai/knowledge/jobs/{job_id}`，状态依次展示排队中/入库中。
5. 任务变为 `indexed`：轮询停止，页面展示「入库成功，共切分 N 个片段」，可继续上传新文档。
6. 任务变为 `failed`：展示后端 `error` 文案与「重新上传」按钮；点击后重新发起上传请求，生成新任务并重新轮询。
7. 校验异常场景：
   - 选择非 `.md/.txt` 文件提示「仅支持 .md 和 .txt 文件」；超过 10MB 提示「文件大小不能超过 10MB」；空文件提示内容无效。
   - 上传时后端返回 400/409/413/415/500/502/503 时展示对应 `msg`；同名文档处理中时上传区域禁用；若仍收到 409，展示后端提示。
8. 轮询接口异常时停止轮询并展示错误与「重试查询」，点击后恢复轮询；任务不会误显示为失败。
9. 离开 `/admin/knowledge` 页面后无残留定时器与在途请求；重新进入页面状态从空闲开始。
