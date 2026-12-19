# AI 客服聊天窗口前端对接计划

## 1. 目标与范围

在现有 Vue 前端中接入 AI 客服契约，点击顶部菜单「AI客服」打开聊天窗口，支持：

- 首次进入无会话时自动创建会话
- 会话列表读取与切换、新建会话
- 历史消息加载与向上翻页（`before_id`）
- 流式对话（SSE over `POST /api/v1/ai/chat/stream`）
- 回答 Markdown 展示、参考来源 `citations`、转人工按钮 `handoff_url`
- 统一展示后端返回的 `msg` 错误提示

**仅改前端，不改任何后端代码。** 不传 `user_id` / `tenant_id`，JWT 继续读取 `localStorage.token` 并携带 `Authorization: Bearer <token>`。

## 2. 现状分析

- [TopMenu/index.vue](file:///d:/Dev/Workspace/taoboss-vue/src/components/TopMenu/index.vue#L65-L70) 已有「AI客服」按钮，但 `@click=""` 为空；当前组件无聊天相关状态与弹窗。
- [request.js](file:///d:/Dev/Workspace/taoboss-vue/src/utils/request.js) 是全局 axios 实例，会自动注入 Bearer token，并对 400/401/404/429/5xx 做全局 `ElMessage` 处理；其错误拦截不适合直接承载流式请求，且 404 会展示通用文案而非后端 `msg`。
- [vite.config.js](file:///d:/Dev/Workspace/taoboss-vue/vite.config.js#L37-L41) 已将 `/api/v1` 代理到 `http://localhost:8080`（Go BFF），AI 接口可直接走同源 `/api/v1/ai/...`，无需修改代理。
- 项目已安装 `marked`（[HelpDetail.vue](file:///d:/Dev/Workspace/taoboss-vue/src/views/help/HelpDetail.vue) 已用于 Markdown 渲染）、Element Plus 图标与组件、`@element-plus/icons-vue`。
- 目前没有 AI 对话相关组件、API 模块或 SSE 解析实现。

## 3. 技术方案与关键决策

### 3.1 新增独立 AI API 模块

新建 `src/api/ai.js`，统一封装 5 个接口，全部使用原生 `fetch`：

| 导出函数 | 请求 |
| --- | --- |
| `createConversation()` | `POST /api/v1/ai/conversations`，body 传 `{}` |
| `listConversations(limit = 50)` | `GET /api/v1/ai/conversations?limit=50` |
| `getConversationMessages(conversationId, { limit = 50, before_id })` | `GET /api/v1/ai/conversations/:id/messages?...` |
| `sendChat({ conversation_id, message })` | `POST /api/v1/ai/chat` |
| `streamChat({ conversation_id, message }, { signal, onEvent })` | `POST /api/v1/ai/chat/stream` |

统一约定：

- 每次请求时从 `localStorage.getItem('token')` 读取 token，设置 `Authorization: Bearer <token>`；JSON 请求设置 `Content-Type: application/json`。
- 请求体只允许 `{ conversation_id, message }`（创建会话传 `{}`），**严禁**附加 `user_id` / `tenant_id`。
- 非流式/流式非 200：解析响应 JSON 的 `msg`（流式错误事件取 `detail`），抛出带 `status`/`msg` 的错误，供组件直接提示。
- `listConversations` 返回值做结构兜底：优先取 `res.data.items`，兼容 `res.data` 直接是数组的情况。
- `streamChat` 用 `resp.body.getReader()` + `TextDecoder({ stream: true })` 解析 SSE：
  - 保留跨 chunk 的 `buffer`，兼容 `\r\n` 和 `\n` 的帧分隔（空行分帧）。
  - 每个 frame 解析 `event:` 与 `data:` 行，`data` 做 `JSON.parse`。
  - 依次回调 `started`、`token`、`done`；收到 `error` 时回调 `{ status, detail }` 后结束读取。
  - 支持 `AbortSignal` 取消；`done`/`error` 后正确 `cancel`/释放 reader。
  - 流在未收到 `done`/`error` 时提前结束，视为连接异常并抛出可展示错误。
- 非流式 `sendChat` 按契约实现并导出，首版 UI 统一使用 `streamChat`。

### 3.2 新增聊天抽屉组件

新建 `src/components/AiChat/index.vue`，使用 `el-drawer` 作为右侧聊天窗口，`append-to-body` 避免被顶部菜单层级遮挡，宽度约 `460px`（小屏可 `100%`），主色沿用 `#0089FA`。

组件接口：

- `props.modelValue`（是否显示），`emits: ['update:modelValue']`。
- 通过 `v-model` 由 TopMenu 控制开关。

核心状态：

- `conversations`、`activeConversationId`、会话列表加载状态
- `messages`（UI 消息数组）、`messagesLoading`、`hasMoreHistory`、`loadingMore`
- `inputText`、`sending`、当前 `AbortController`
- 历史会话弹层开关

### 3.3 首次打开与会话初始化流程

打开抽屉时（`watch(() => props.modelValue)`）：

1. 调 `listConversations(50)` 刷新会话列表。
2. 若当前没有选中会话：
   - 列表非空：默认选第一条（最近会话），调历史消息接口加载最近 50 条。
   - 列表为空：调 `createConversation()`，将返回的会话加入列表并选中，消息区展示空态欢迎语。
3. 若已有当前会话，保持当前聊天内容不丢失，只刷新列表。

会话操作：

- 「新会话」按钮：调用 `createConversation()`，新会话置顶并切换，清空当前消息区。
- 「历史会话」按钮：打开 `el-popover` 列表，展示 `title || '未命名会话'` 与 `last_message_at`/`created_at`；点击切换会话并加载最近 50 条消息。
- 发送过程中禁用「新会话」和会话切换，避免并发流错乱；关闭抽屉或组件卸载时中止当前流。

### 3.4 历史消息与向上翻页

- `GET /conversations/:id/messages?limit=50` 首次加载最近 50 条。
- 历史消息映射为 UI 消息：`role`、`content`、`citations`、`handoff_required`、`handoff_ticket_id`、`created_at`、`id`、`message_id`。
- 接口未返回 `has_more`：按本页数量判断，`items.length === 50` 时显示「加载更早消息」。
- 点击加载更早消息：取当前历史消息中最小的数字 `id` 作为 `before_id` 请求上一页；将旧消息按原顺序前插，按 `id` 去重；记录滚动位置，渲染后恢复避免跳动。
- 切换会话时用请求序号或当前会话比对丢弃过期响应。
- 假定接口 `items` 按时间正序（旧 → 新）返回；若返回顺序相反，以接口实际契约为准在映射时对齐。

### 3.5 流式发送流程

发送消息（点击发送按钮或 Enter，Shift+Enter 换行；输入法 `compositionstart/end` 期间不触发发送）：

1. `trim()` 后校验：非空；长度 `<= 4000`，超限提示「单条消息不能超过 4000 字」并阻止发送。
2. 若无 `conversation_id`，先创建会话。
3. 本地追加用户消息（右对齐蓝色气泡）和 assistant 占位消息（左对齐，显示「思考中/输入中」状态），清空输入框，滚动到底部。
4. 调 `streamChat`：
   - `started`：进入流式输出状态。
   - `token`：将 `data.text` 增量追加到当前 assistant 消息，滚动到底部。
   - `done`：用返回的 `data` 补全 assistant 消息的 `message_id`、`citations`、`handoff_required`、`handoff_url`，标记流结束；更新本地会话的 `last_message_at` 并置顶。
   - `error`：展示 `data.detail` 错误提示；若已输出部分内容则保留并附加错误状态，若尚未输出则显示失败提示气泡。
5. `catch`：区分 `AbortError`（关闭/取消导致，不提示）与真实错误；真实错误用 `ElMessage.error(err.message)` 展示后端 `msg`，并结束 loading 状态。
6. `finally`：清理 `sending` 与 controller，恢复输入。

### 3.6 消息展示

- assistant 内容使用项目已安装的 `marked` 渲染 Markdown（`gfm: true`、`breaks: true`，与帮助详情页风格一致），并转义/禁用原始 HTML，防止 `v-html` 注入；样式约束在消息气泡内（代码块、列表、表格、链接不溢出）。
- `citations`：非空时去重 `source`，在回答下方展示「参考来源：faq.md」等可读标签。
- 转人工：
  - **禁止**前端硬编码旺旺链接，**禁止**在异步回调中自动 `window.open`。
  - `handoff_required === true` 且存在 `handoff_url` 时，在消息内渲染「联系人工客服」按钮，点击才执行 `window.open(handoffUrl, '_blank')`。
  - 历史消息只返回 `handoff_required` / `handoff_ticket_id`、没有 `handoff_url`：展示「已转人工客服」状态标签，不渲染跳转按钮。
- 加载历史消息、空会话、发送中、失败状态均有对应文案与 loading 态。

### 3.7 接入顶部菜单

修改 [TopMenu/index.vue](file:///d:/Dev/Workspace/taoboss-vue/src/components/TopMenu/index.vue)：

- 引入 `AiChatDrawer` 组件。
- 新增 `const showAiChat = ref(false)`。
- 第 65 行按钮改为 `@click="showAiChat = true"`。
- 模板中挂载 `<AiChatDrawer v-model="showAiChat" />`。
- 不改动其他菜单项、帮助中心、续费逻辑和注释掉的「联系客服」代码。

## 4. 涉及文件

| 操作 | 文件 | 说明 |
| --- | --- | --- |
| 新增 | `src/api/ai.js` | 5 个 AI 接口封装 + SSE 流解析 + 错误归一化 |
| 新增 | `src/components/AiChat/index.vue` | AI 客服抽屉：会话列表、历史消息、流式聊天、引用与转人工 |
| 修改 | `src/components/TopMenu/index.vue` | AI 客服按钮打开抽屉，挂载聊天组件 |

不修改：后端代码、`vite.config.js`、`router.js`、`utils/request.js`。

## 5. 假设与约定

- `GET /api/v1/ai/conversations` 返回结构与历史消息一致，`data.items` 为会话数组；代码对 `data` 直接为数组也做兼容。
- 会话列表项字段：`conversation_id`、`title`、`last_message_at`、`created_at`。
- 历史消息 `items` 按时间升序返回，`id` 为递增数字，可用于 `before_id`。
- 历史消息不包含 `handoff_url`，历史转人工仅展示状态，不构造链接。
- `/api/v1` 请求经现有 Vite 代理到 Go BFF，生产环境同源部署。
- 后端错误信息统一以 `msg`/`detail` 为准，前端直接展示。

## 6. 验证步骤

1. 执行 `npm run build`，确认无编译/语法错误。
2. 启动前端与本地 Go BFF，点击顶部「AI客服」：
   - 无会话时自动创建会话，消息区展示欢迎空态。
   - 输入问题发送，观察请求为 `POST /api/v1/ai/chat/stream`，请求头带 `Authorization: Bearer ...`，请求体只有 `conversation_id` 和 `message`，无 `user_id/tenant_id`。
   - 回答逐字流式出现，完成后展示 Markdown 内容与参考来源。
3. 触发转人工场景：仅显示「联系人工客服」按钮，点击后才打开 `handoff_url`，不自动弹窗。
4. 刷新/重新打开后能从历史会话加载消息；超过 50 条时「加载更早消息」通过 `before_id` 正确前插且滚动位置不跳动。
5. 校验异常：空消息/超 4000 字拦截；后端返回 400/429/502/503 时将 `msg` 展示给用户；关闭抽屉能中止进行中的流。
6. 检查历史消息含 `citations`、`handoff_required` 时展示正确，历史转人工不出现硬编码旺旺链接。
