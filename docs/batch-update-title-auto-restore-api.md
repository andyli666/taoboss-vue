# 批量改标题 —— 定时修改 + 自动恢复（前端对接文档）

> 后端已实现，本文档面向前端。所有改动**向后兼容**：新字段都是可选的，未传时行为与现有版本完全一致。
> 上线前后端需执行一次迁移：`go run ./cmd/migrate -only title_auto_restore`。

## 一、功能说明

「批量改标题」任务支持在修改完成后，按固定延迟**自动把标题改回修改前的原标题**：

- 一次性任务：如 12-03 10:00 改成活动标题，改完 12 小时后（22:00）自动改回。
- 循环任务：每轮「修改 → 延迟后恢复 → 下一轮修改」，如每天 10:00 改、22:00 恢复，次日 10:00 再改。
- 恢复对象是**本轮真实改成功的商品**（按明细快照精确还原），不重新套用筛选条件，因此不会错改/漏改。
- 恢复不计入当日改标题配额。

## 二、接口变更总览

| 接口 | 变更 |
| --- | --- |
| `POST /batch-update-title/create-scheduled-task` | 请求体新增 `autoRestore`、`restoreDelayMinutes` |
| `POST /batch-update-title/create-task`（立即任务） | 同上（可选） |
| `POST /batch-update-title/preview` | 接口不变，**前端交互需调整**（见第六节） |
| `GET /batch-update-title/task-progress` | 返回新增 `phase`；恢复阶段 `total/success/progress/message` 语义变化 |
| `GET /batch-update-title/running-task` | 返回新增 `phase` |
| `POST /batch-update-title/cancel-task` | 语义不变（取消只停任务、不动标题）；取消时额外清空 `phase`，等待恢复阶段取消会写 `restoreError` |
| `POST /batch-update-title/get-shop-record` | 行数据新增 `autoRestore`、`phase`、`nextRunTime`、`restoreError` |
| `POST /batch-update-title/get-shop-record-details` | 字段不变，`msg`/`recovered`/`recoverNum` 会体现自动恢复结果 |

统一响应结构不变：`{ "code": 0, "msg": "success", "data": ... }`，`code=4031` 为版本限额超限（沿用现有处理）。

## 三、创建任务

### 3.1 定时任务 `POST /batch-update-title/create-scheduled-task`

在原有 `filterForm` + `updateContentForm` 基础上，`updateContentForm` 新增两个字段：

```json
{
  "filterForm": { "...": "现有字段不变" },
  "updateContentForm": {
    "domains": [], "prefix": "", "suffix": "", "addIndex": 1, "addWord": "",
    "executeMode": "scheduled",
    "taskTime": "2026-12-03 10:00:00",
    "repeat": 1,
    "autoRestore": true,
    "restoreDelayMinutes": 720
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `autoRestore` | bool | 否 | 是否开启「修改完成后自动恢复原标题」，默认 `false` |
| `restoreDelayMinutes` | int | 开启恢复时必填 | 修改完成后延迟多少分钟恢复，取值 **1 ~ 43200**（1 分钟 ~ 30 天） |

成功响应：`{ "taskId": "123" }`。

### 3.2 立即任务 `POST /batch-update-title/create-task`

同样支持这两个字段（立即改标题，延迟后自动改回）：

```json
{
  "filterForm": { "...": "..." },
  "updateContentForm": { "domains": [], "autoRestore": true, "restoreDelayMinutes": 60 }
}
```

> 立即任务的 `executeMode` / `taskTime` / `repeat` 由后端强制覆盖，前端无需传。

### 3.3 新增的后端校验（前端需展示对应文案）

| 场景 | 后端返回 `msg` |
| --- | --- |
| 延迟不在 1~43200 | 恢复延迟需在 1 分钟到 30 天之间 |
| 循环任务恢复时刻 ≥ 下次循环时刻 | 恢复时间（2026-12-03 22:00:00）必须早于下次循环执行时间（2026-12-04 10:00:00），请缩短恢复延迟或调整重复周期 |
| 有任务处于「等待恢复」阶段 | 您有改标题任务（ID 123）等待自动恢复（2026-12-03 22:00:00），可等待恢复完成，或在修改记录中取消任务（取消不回滚标题）后再创建新任务 |

**前端预校验建议**：选择循环时，提示「恢复延迟必须小于重复周期」（每天 < 24 小时、每周 < 7 天、工作日/周末 < 24 小时），避免提交后才报错。

## 四、进度与进行中任务

### 4.1 `GET /batch-update-title/task-progress?task_id=123`

```json
{
  "code": 0,
  "data": {
    "status": "running",
    "phase": "restore",
    "progress": 40,
    "message": "正在恢复原标题",
    "total": 100,
    "success": 40,
    "fail": 0,
    "skip": 0
  }
}
```

| 字段 | 说明 |
| --- | --- |
| `status` | 三态不变：`running` / `complete` / `error` |
| `phase` | **新增**：`modify`（修改阶段）/ `restore`（恢复阶段）/ `""`（已终结） |
| `total/success/progress` | `phase=restore` 时表示**恢复**进度（本轮成功明细数 / 已恢复数）；`message` 为「将在 2026-12-03 22:00:00 自动恢复原标题」或「正在恢复原标题」 |

> 注意：`phase=restore` 且任务还在等待时，`status` 仍返回 `running`，进度条保持轮询即可（与现有轮询逻辑兼容）。

### 4.2 `GET /batch-update-title/running-task`

```json
{ "code": 0, "data": { "taskId": "123", "progress": 0, "phase": "restore" } }
```

- `phase=restore` + `progress=0` 表示「已改完，等待到点恢复」，页面刷新后仍能恢复到该状态提示。
- 无进行中任务时 `data` 仍为 `null`。

## 五、修改记录

### 5.1 `POST /batch-update-title/get-shop-record`

`data.rows[]` 新增 4 个字段（原有字段不变）：

```json
{
  "id": 123,
  "status": "pending",
  "datetime": "2026-12-03 10:03:21",
  "updateRangeText": "...",
  "updateContentText": "...",
  "total": 100, "success": 100, "fail": 0, "skip": 0,
  "autoRestore": true,
  "phase": "restore",
  "nextRunTime": "2026-12-03 22:03:21",
  "restoreError": ""
}
```

| 字段 | 说明 |
| --- | --- |
| `autoRestore` | 该任务是否开启了自动恢复（控制列表是否展示恢复相关列/文案） |
| `phase` | `modify` / `restore` / `""`（已终结，含未开启自动恢复的普通任务） |
| `nextRunTime` | 下一动作时间：`phase=restore` 时是**恢复时间**，`phase=modify` 时是**下次修改时间** |
| `restoreError` | 恢复阶段失败摘要，如「恢复失败 3 个商品」；等待恢复时被取消则为「任务已取消，标题未恢复」；空表示无失败 |

推荐展示：
- `phase=restore` 且 `status=pending` → 状态显示「待恢复」，并展示 `nextRunTime`（附倒计时）。
- `phase=""` 且 `status=cancel` → 显示已取消，并在 `restoreError` 非空时提示「标题未恢复，可在明细中恢复」。
- `phase=""` 且 `autoRestore=true` → 说明修改与恢复都已完成，可展示 `restoreError`（如有）。
- `activeCount` 逻辑不变（等待恢复的任务也计入，前端可继续用它控制自动刷新）。

### 5.2 `POST /batch-update-title/get-shop-record-details`

字段不变。自动恢复后的表现：
- 恢复成功的明细：`recovered=true`、`recoverNum` 递增，`msg` 为空。
- 恢复失败的明细：原 `status` 不变，`msg` 变为 `恢复失败: <淘宝错误信息>`。
- 明细列表「恢复」按钮请继续按现有 `recovered` 过滤；已自动恢复的行不应再出现在可恢复集合里（后端已自动排除）。

## 六、前端需要改的交互（重要）

1. **创建任务时**：增加「修改后自动恢复原标题」开关；开启后显示延迟输入（建议单位可选 小时/天，前端换算成分钟提交，默认 12 小时 = 720）。仅普通标题页 `batch-update-title` 需要，导购标题不变。
2. **预览不再无条件拦截提交**：当前前端在预览结果全部 `hasChange=false` 时禁止创建任务，这会导致「先改成 A、再改回原样」的第二个任务建不出来。请改为：
   - 定时任务 / 开启自动恢复的任务：**允许提交**，把无变化提示改成「当前筛选结果暂无变化，任务到点执行时会按当时标题重新计算」。
   - 立即任务：保持现有拦截即可（也可以放开，后端同样会在执行时跳过无变化行）。
3. **记录列表**：按第 5.1 节展示 `phase` / `nextRunTime` / `restoreError`（列或状态文案均可）。
4. **取消按钮**：取消只停止任务/循环，**不会改动标题**。
   - 在「待恢复」阶段取消：恢复不再执行，标题停在改后状态，记录行 `restoreError` 为「任务已取消，标题未恢复」，`phase` 变为空、`status=cancel`。
   - 需要把标题改回时，让用户到该任务的记录明细里对成功记录点「恢复」（后端已支持，详情页按 `recovered` 过滤即可）。
   - 确认弹窗文案建议：「取消后不再执行（含自动恢复），标题保持当前状态，是否继续？」

## 七、联调 Checklist

- [ ] 定时任务 + `autoRestore=true` + `restoreDelayMinutes=2`：到点后记录列表出现 `phase=restore`，`/task-progress` 返回恢复阶段文案。
- [ ] 恢复完成后：淘宝标题回到原标题，记录行 `status` 回填为修改结果、`phase=""`、`restoreError=""`。
- [ ] 循环任务 `repeat=1` + 延迟 720：恢复后记录 `nextRunTime` 变为次日同一时刻。
- [ ] 延迟非法 / 延迟晚于下次循环：接口返回对应中文错误。
- [ ] 「待恢复」阶段创建新任务：返回带任务 ID 和恢复时间的互斥提示。
- [ ] 「待恢复」阶段点取消：任务变为 `cancel`，标题**保持改后状态**，`restoreError` 显示「任务已取消，标题未恢复」；随后在明细里点「恢复」可改回原标题。
- [ ] 预览全部无变化时创建定时任务：不再被前端拦截，任务创建成功。
