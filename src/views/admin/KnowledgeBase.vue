<template>
    <div class="knowledge-page">
        <div class="page-header">
            <div>
                <h2>知识库文档管理</h2>
                <p class="page-desc">上传 .md / .txt 文档到 AI 客服知识库，系统自动切片并入库（仅管理员）</p>
            </div>
            <el-button v-if="isAdmin" type="primary" @click="openUploadDialog">上传文档</el-button>
        </div>

        <el-result v-if="!isAdmin" icon="warning" title="仅管理员可访问" sub-title="该页面仅对管理员账号开放" />

        <el-card v-else class="list-card" shadow="never">
            <template #header>
                <div class="card-header">
                    <span>文档列表</span>
                    <el-button link type="primary" :disabled="listLoading" @click="loadDocuments">
                        刷新
                    </el-button>
                </div>
            </template>

            <div v-if="listError" class="list-error">
                <span>加载文档列表失败：{{ listError }}</span>
                <el-button link type="primary" @click="loadDocuments">重试</el-button>
            </div>

            <el-table
                v-loading="listLoading"
                :data="documents"
                class="doc-table"
                empty-text="暂无文档，点击右上角「上传文档」开始添加"
            >
                <el-table-column prop="filename" label="文件名" min-width="260" show-overflow-tooltip>
                    <template #default="{ row }">
                        <span class="doc-name">{{ row.filename || row.source }}</span>
                    </template>
                </el-table-column>
                <el-table-column label="状态" width="120">
                    <template #default="{ row }">
                        <el-tag :type="statusTagType(row.status)" effect="light" size="small">
                            {{ statusLabel(row.status) }}
                        </el-tag>
                    </template>
                </el-table-column>
                <el-table-column label="更新时间" width="180">
                    <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
                </el-table-column>
                <el-table-column label="操作" width="100" align="right">
                    <template #default="{ row }">
                        <el-button
                            link
                            type="danger"
                            :loading="deletingSource === row.source"
                            :disabled="!!deletingSource && deletingSource !== row.source"
                            @click="handleDelete(row)"
                        >
                            删除
                        </el-button>
                    </template>
                </el-table-column>
            </el-table>
        </el-card>

        <el-dialog
            v-model="uploadDialogVisible"
            title="上传知识库文档"
            width="800px"
            :close-on-click-modal="false"
            :before-close="handleDialogBeforeClose"
            @closed="handleDialogClosed"
        >
            <div class="upload-tip">
                支持 .md / .txt 文件，UTF-8 编码，单文件不超过 10MB，单次最多选择 20 个文件
            </div>

            <el-upload
                ref="uploadRef"
                class="knowledge-upload"
                drag
                multiple
                accept=".md,.txt"
                :auto-upload="false"
                :show-file-list="false"
                :on-change="handleFileChange"
            >
                <el-icon class="upload-icon"><UploadFilled /></el-icon>
                <div class="upload-text">将文件拖到此处，或点击选择文件（支持多选）</div>
                <div class="upload-hint">仅支持 .md / .txt，UTF-8 编码，单文件不超过 10MB</div>
            </el-upload>

            <template v-if="queue.length">
                <div class="queue-summary">
                    <span>共 {{ summary.total }} 个</span>
                    <span class="summary-dot">·</span>
                    <span>上传中 {{ summary.uploading }}</span>
                    <span class="summary-dot">·</span>
                    <span>处理中 {{ summary.processing }}</span>
                    <span class="summary-dot">·</span>
                    <span class="summary-success">成功 {{ summary.success }}</span>
                    <span class="summary-dot">·</span>
                    <span class="summary-failed">失败 {{ summary.failed }}</span>
                </div>

                <el-table :data="queue" class="queue-table" max-height="360" size="small">
                    <el-table-column prop="filename" label="文件名" min-width="180" show-overflow-tooltip>
                        <template #default="{ row }">
                            <span class="doc-name">{{ row.filename }}</span>
                        </template>
                    </el-table-column>
                    <el-table-column label="大小" width="82">
                        <template #default="{ row }">{{ formatSize(row.size) }}</template>
                    </el-table-column>
                    <el-table-column label="状态" width="102">
                        <template #default="{ row }">
                            <el-tag :type="queueStatusTagType(row)" effect="light" size="small">
                                {{ queueStatusLabel(row) }}
                            </el-tag>
                        </template>
                    </el-table-column>
                    <el-table-column label="说明" min-width="180">
                        <template #default="{ row }">
                            <div v-if="row.status === 'rejected' || row.status === 'failed'" class="row-error">
                                {{ row.error }}
                            </div>
                            <div v-else-if="row.pollError" class="row-error">状态查询失败：{{ row.pollError }}</div>
                            <div v-else-if="row.status === 'indexed'" class="row-success">
                                入库成功，共切分 {{ Number(row.chunks) || 0 }} 个片段
                            </div>
                            <div v-else class="row-muted">{{ queueStatusText(row) }}</div>
                        </template>
                    </el-table-column>
                    <el-table-column label="操作" width="132" align="right">
                        <template #default="{ row }">
                            <el-button
                                v-if="row.status === 'failed'"
                                link
                                type="primary"
                                @click="retryItem(row)"
                            >
                                重试
                            </el-button>
                            <el-button
                                v-else-if="row.pollError && row.jobId"
                                link
                                type="primary"
                                @click="retryItemPolling(row)"
                            >
                                重试查询
                            </el-button>
                            <el-button v-if="canRemove(row)" link type="danger" @click="removeItem(row)">
                                移除
                            </el-button>
                        </template>
                    </el-table-column>
                </el-table>
            </template>

            <template #footer>
                <el-button :disabled="!canRetryAll" @click="retryAllFailed">全部重试</el-button>
                <el-button @click="handleCloseDialog">关闭</el-button>
            </template>
        </el-dialog>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import 'element-plus/es/components/message-box/style/css'
import 'element-plus/es/components/message/style/css'
import { ElMessage, ElMessageBox } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import {
    deleteKnowledgeDocument,
    getKnowledgeJob,
    listKnowledgeDocuments,
    uploadKnowledgeDocument,
} from '@/api/ai'

const POLL_INTERVAL = 3000
const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_BATCH_COUNT = 20
const MAX_CONCURRENCY = 3
const TERMINAL_STATUSES = ['indexed', 'failed']
const ACTIVE_UPLOAD_STATUSES = ['pending', 'uploading']
const PROCESSING_STATUSES = ['queued', 'indexing']
const LIST_STATUS_LABEL = {
    queued: '排队中',
    indexing: '索引中',
    indexed: '已入库',
    failed: '失败',
}
const QUEUE_STATUS_LABEL = {
    rejected: '校验未通过',
    pending: '待上传',
    uploading: '上传中',
    queued: '排队中',
    indexing: '索引中',
    indexed: '已入库',
    failed: '失败',
}
const QUEUE_STATUS_TEXT = {
    pending: '等待上传...',
    uploading: '上传中...',
    queued: '排队中，等待处理...',
    indexing: '正在入库，请稍候...',
}

const uploadRef = ref(null)
const queue = ref([])
const uploadDialogVisible = ref(false)

const documents = ref([])
const listLoading = ref(false)
const listError = ref('')
const deletingSource = ref('')

let uidSeed = 0
let activeUploads = 0
let flushTimer = null
let refreshTimer = null
const controllers = new Map()
const pollTimers = new Map()
const pollSeqs = new Map()
const selectedBuffer = []

const parseJwtPayload = (token) => {
    const parts = String(token || '').split('.')
    if (parts.length !== 3) return null
    try {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
        const binary = atob(padded)
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
        return JSON.parse(new TextDecoder().decode(bytes))
    } catch (err) {
        return null
    }
}

const resolveIsAdmin = () => {
    const payload = parseJwtPayload(localStorage.getItem('token'))
    if (payload && typeof payload.role === 'string') {
        return payload.role === 'admin'
    }
    try {
        const user = JSON.parse(localStorage.getItem('user') || '{}')
        return user?.role === 'admin'
    } catch (err) {
        return false
    }
}

const isAdmin = ref(resolveIsAdmin())

const statusLabel = (status) => LIST_STATUS_LABEL[status] || status || '-'
const statusTagType = (status) => {
    if (status === 'indexed') return 'success'
    if (status === 'indexing' || status === 'queued') return 'warning'
    if (status === 'failed') return 'danger'
    return 'info'
}
const formatTime = (value) => {
    if (!value) return '-'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return String(value)
    const pad = (n) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
const formatSize = (bytes) => {
    const size = Number(bytes) || 0
    if (size < 1024) return `${size} B`
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
    return `${(size / 1024 / 1024).toFixed(2)} MB`
}

const queueStatusLabel = (item) => QUEUE_STATUS_LABEL[item.status] || '处理中'
const queueStatusTagType = (item) => {
    if (item.status === 'indexed') return 'success'
    if (item.status === 'failed' || item.status === 'rejected') return 'danger'
    if (item.status === 'pending' || item.status === 'uploading') return 'info'
    return 'warning'
}
const queueStatusText = (item) => QUEUE_STATUS_TEXT[item.status] || '处理中，请稍候...'

const summary = computed(() => {
    const result = { total: queue.value.length, uploading: 0, processing: 0, success: 0, failed: 0 }
    queue.value.forEach((item) => {
        if (ACTIVE_UPLOAD_STATUSES.includes(item.status)) result.uploading += 1
        else if (PROCESSING_STATUSES.includes(item.status)) result.processing += 1
        else if (item.status === 'indexed') result.success += 1
        else result.failed += 1
    })
    return result
})

const hasActiveItems = computed(() =>
    queue.value.some((item) =>
        [...ACTIVE_UPLOAD_STATUSES, ...PROCESSING_STATUSES].includes(item.status)
    )
)

const canRetryAll = computed(() => {
    const hasFailed = queue.value.some((item) => item.status === 'failed')
    const hasPendingUpload = queue.value.some((item) => ACTIVE_UPLOAD_STATUSES.includes(item.status))
    return hasFailed && !hasPendingUpload
})

const canRemove = (row) => !ACTIVE_UPLOAD_STATUSES.includes(row.status)

const loadDocuments = async () => {
    if (!isAdmin.value) return
    listLoading.value = true
    listError.value = ''
    try {
        documents.value = await listKnowledgeDocuments()
    } catch (err) {
        listError.value = err?.message || '请稍后重试'
    } finally {
        listLoading.value = false
    }
}

const handleDelete = async (doc) => {
    if (!doc?.source || deletingSource.value) return
    try {
        await ElMessageBox.confirm(
            `确定删除文档「${doc.filename || doc.source}」吗？删除后不可恢复。`,
            '删除确认',
            {
                type: 'warning',
                confirmButtonText: '删除',
                cancelButtonText: '取消',
            }
        )
    } catch (err) {
        return
    }

    deletingSource.value = doc.source
    try {
        await deleteKnowledgeDocument(doc.source)
        ElMessage.success('删除成功')
        await loadDocuments()
    } catch (err) {
        ElMessage.error(err?.message || '删除失败，请稍后重试')
        if (err?.status === 404) {
            loadDocuments()
        }
    } finally {
        deletingSource.value = ''
    }
}

const isItemInQueue = (uid) => queue.value.some((item) => item.uid === uid)

const abortItemRequest = (uid) => {
    const controller = controllers.get(uid)
    if (controller) {
        controller.abort()
        controllers.delete(uid)
    }
}

const abortAllRequests = () => {
    controllers.forEach((controller) => controller.abort())
    controllers.clear()
}

const stopItemPolling = (item) => {
    const timer = pollTimers.get(item.uid)
    if (timer) {
        clearTimeout(timer)
        pollTimers.delete(item.uid)
    }
    pollSeqs.set(item.uid, (pollSeqs.get(item.uid) || 0) + 1)
}

const scheduleRefreshDocuments = () => {
    if (refreshTimer) clearTimeout(refreshTimer)
    refreshTimer = setTimeout(() => {
        refreshTimer = null
        loadDocuments()
    }, 500)
}

const startItemPolling = (item) => {
    if (!item?.jobId) return
    stopItemPolling(item)
    item.pollError = ''
    const uid = item.uid
    const jobId = item.jobId
    const seq = pollSeqs.get(uid)

    const tick = async () => {
        if (pollSeqs.get(uid) !== seq || !isItemInQueue(uid)) return
        const controller = new AbortController()
        controllers.set(uid, controller)
        try {
            const data = await getKnowledgeJob(jobId, { signal: controller.signal })
            if (pollSeqs.get(uid) !== seq || !isItemInQueue(uid)) return
            item.pollError = ''
            item.chunks = Number(data?.chunks) || 0
            if (TERMINAL_STATUSES.includes(data?.status)) {
                item.status = data.status
                if (data.status === 'failed') {
                    item.error = data?.error || '入库失败，请重新上传'
                }
                stopItemPolling(item)
                if (data.status === 'indexed') {
                    ElMessage.success(`「${item.filename}」入库成功`)
                    scheduleRefreshDocuments()
                }
                return
            }
            item.status = data?.status || item.status
        } catch (err) {
            if (err?.name === 'AbortError' || pollSeqs.get(uid) !== seq || !isItemInQueue(uid)) return
            stopItemPolling(item)
            item.pollError = err?.message || '查询任务状态失败'
            return
        } finally {
            if (controllers.get(uid) === controller) {
                controllers.delete(uid)
            }
        }
        if (pollSeqs.get(uid) === seq && isItemInQueue(uid)) {
            pollTimers.set(uid, setTimeout(tick, POLL_INTERVAL))
        }
    }

    pollTimers.set(uid, setTimeout(tick, POLL_INTERVAL))
}

const failPendingItems = (message) => {
    queue.value.forEach((item) => {
        if (item.status === 'pending') {
            item.status = 'failed'
            item.error = message
        }
    })
}

const pumpQueue = () => {
    while (activeUploads < MAX_CONCURRENCY) {
        const next = queue.value.find((item) => item.status === 'pending')
        if (!next) break
        startUploadItem(next)
    }
}

const startUploadItem = (item) => {
    activeUploads += 1
    stopItemPolling(item)
    abortItemRequest(item.uid)
    item.status = 'uploading'
    item.error = ''
    item.pollError = ''
    item.jobId = ''
    item.chunks = 0

    const controller = new AbortController()
    controllers.set(item.uid, controller)

    uploadKnowledgeDocument(item.file, { signal: controller.signal })
        .then((data) => {
            if (!isItemInQueue(item.uid)) return
            item.jobId = data?.id || ''
            item.chunks = Number(data?.chunks) || 0
            if (data?.status === 'indexed') {
                item.status = 'indexed'
                ElMessage.success(`「${item.filename}」入库成功`)
                scheduleRefreshDocuments()
                return
            }
            if (data?.status === 'failed') {
                item.status = 'failed'
                item.error = data?.error || '入库失败，请重新上传'
                return
            }
            if (!item.jobId) {
                item.status = 'failed'
                item.error = '上传失败，请稍后重试'
                return
            }
            item.status = data?.status || 'queued'
            startItemPolling(item)
        })
        .catch((err) => {
            if (err?.name === 'AbortError' || !isItemInQueue(item.uid)) return
            const message = err?.message || '上传失败，请稍后重试'
            item.status = 'failed'
            item.error = message
            if (err?.status === 401 || err?.status === 403) {
                failPendingItems(message)
            }
        })
        .finally(() => {
            if (controllers.get(item.uid) === controller) {
                controllers.delete(item.uid)
            }
            activeUploads -= 1
            pumpQueue()
        })
}

const validateFile = (file) => {
    const name = String(file?.name || '').toLowerCase()
    if (!name.endsWith('.md') && !name.endsWith('.txt')) {
        return '仅支持 .md 和 .txt 文件'
    }
    if (file.size > MAX_FILE_SIZE) {
        return '文件大小不能超过 10MB'
    }
    if (file.size === 0) {
        return '文件内容无效：请确认为非空 UTF-8 文本'
    }
    return ''
}

const pushRejected = (file, error) => {
    queue.value.push({
        uid: ++uidSeed,
        file,
        filename: file.name,
        size: file.size,
        status: 'rejected',
        jobId: '',
        chunks: 0,
        error,
        pollError: '',
    })
}

const flushSelected = () => {
    flushTimer = null
    const files = selectedBuffer.splice(0)
    uploadRef.value?.clearFiles?.()
    if (!files.length) return

    const existingNames = new Set(queue.value.map((item) => item.filename))
    const batchNames = new Set()
    const activeNames = new Set(
        queue.value
            .filter((item) =>
                [...ACTIVE_UPLOAD_STATUSES, ...PROCESSING_STATUSES].includes(item.status)
            )
            .map((item) => item.filename)
    )

    files.forEach((file, index) => {
        const name = file.name
        if (index >= MAX_BATCH_COUNT) {
            pushRejected(file, `单次最多选择 ${MAX_BATCH_COUNT} 个文件`)
            return
        }
        const error = validateFile(file)
        if (error) {
            batchNames.add(name)
            pushRejected(file, error)
            return
        }
        if (activeNames.has(name)) {
            batchNames.add(name)
            pushRejected(file, '该文件名正在处理中，请稍后重试')
            return
        }
        if (existingNames.has(name) || batchNames.has(name)) {
            batchNames.add(name)
            pushRejected(file, '同一批次存在重名文件')
            return
        }
        batchNames.add(name)
        queue.value.push({
            uid: ++uidSeed,
            file,
            filename: name,
            size: file.size,
            status: 'pending',
            jobId: '',
            chunks: 0,
            error: '',
            pollError: '',
        })
    })

    pumpQueue()
}

const handleFileChange = (uploadFile) => {
    const file = uploadFile?.raw
    if (!file) return
    selectedBuffer.push(file)
    if (flushTimer) clearTimeout(flushTimer)
    flushTimer = setTimeout(flushSelected, 0)
}

const retryItem = (item) => {
    if (!isItemInQueue(item.uid) || item.status !== 'failed') return
    stopItemPolling(item)
    item.status = 'pending'
    item.error = ''
    item.pollError = ''
    item.jobId = ''
    item.chunks = 0
    pumpQueue()
}

const retryItemPolling = (item) => {
    if (!item?.jobId) return
    startItemPolling(item)
}

const retryAllFailed = () => {
    if (!canRetryAll.value) return
    queue.value.forEach((item) => {
        if (item.status !== 'failed') return
        stopItemPolling(item)
        item.status = 'pending'
        item.error = ''
        item.pollError = ''
        item.jobId = ''
        item.chunks = 0
    })
    pumpQueue()
}

const removeItem = (item) => {
    if (!canRemove(item)) return
    stopItemPolling(item)
    abortItemRequest(item.uid)
    queue.value = queue.value.filter((entry) => entry.uid !== item.uid)
}

const openUploadDialog = () => {
    uploadDialogVisible.value = true
}

const confirmCloseIfBusy = async () => {
    if (!hasActiveItems.value) return true
    try {
        await ElMessageBox.confirm(
            '仍有任务正在上传或处理，关闭后将停止状态刷新，是否继续？',
            '确认关闭',
            {
                type: 'warning',
                confirmButtonText: '继续关闭',
                cancelButtonText: '取消',
            }
        )
        return true
    } catch (err) {
        return false
    }
}

const handleDialogBeforeClose = async (done) => {
    const ok = await confirmCloseIfBusy()
    if (ok) done()
}

const handleCloseDialog = async () => {
    const ok = await confirmCloseIfBusy()
    if (ok) uploadDialogVisible.value = false
}

const handleDialogClosed = () => {
    const hadAttempts = queue.value.some((item) => item.status !== 'rejected')
    queue.value.forEach((item) => stopItemPolling(item))
    abortAllRequests()
    queue.value = []
    selectedBuffer.length = 0
    if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = null
    }
    uploadRef.value?.clearFiles?.()
    if (hadAttempts) {
        scheduleRefreshDocuments()
    }
}

onMounted(() => {
    loadDocuments()
})

onBeforeUnmount(() => {
    queue.value.forEach((item) => stopItemPolling(item))
    abortAllRequests()
    if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = null
    }
    if (refreshTimer) {
        clearTimeout(refreshTimer)
        refreshTimer = null
    }
})
</script>

<style scoped>
.knowledge-page {
    padding: 20px;
    background: #f5f7fa;
    min-height: 100vh;
}

.page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
}

.page-header h2 {
    margin: 0 0 8px 0;
    font-size: 24px;
    font-weight: 600;
    color: #303133;
}

.page-desc {
    margin: 0;
    color: #909399;
    font-size: 14px;
}

.list-card {
    border-radius: 12px;
    border: none;
}

.card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
}

.list-error {
    margin-bottom: 12px;
    padding: 10px 12px;
    border-radius: 8px;
    background: #fef0f0;
    color: #f56c6c;
    font-size: 13px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
}

.doc-name {
    color: #303133;
}

.upload-tip {
    margin-bottom: 12px;
    font-size: 13px;
    color: #909399;
}

.knowledge-upload :deep(.el-upload-dragger) {
    padding: 36px 20px;
    border-radius: 10px;
    transition: border-color 0.2s, background 0.2s;
}

.knowledge-upload :deep(.el-upload-dragger:hover) {
    border-color: #0089fa;
    background: #f0f7ff;
}

.upload-icon {
    font-size: 44px;
    color: #0089fa;
    margin-bottom: 8px;
}

.upload-text {
    font-size: 14px;
    color: #303133;
}

.upload-hint {
    margin-top: 6px;
    font-size: 12px;
    color: #909399;
}

.queue-summary {
    margin-top: 16px;
    padding: 10px 12px;
    border-radius: 8px;
    background: #f0f7ff;
    color: #606266;
    font-size: 13px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
}

.summary-dot {
    color: #c0c4cc;
}

.summary-success {
    color: #67c23a;
}

.summary-failed {
    color: #f56c6c;
}

.queue-table {
    margin-top: 12px;
    width: 100%;
}

.row-error {
    color: #f56c6c;
    font-size: 12px;
    line-height: 1.5;
    word-break: break-word;
}

.row-success {
    color: #67c23a;
    font-size: 12px;
    line-height: 1.5;
}

.row-muted {
    color: #909399;
    font-size: 12px;
    line-height: 1.5;
}
</style>
