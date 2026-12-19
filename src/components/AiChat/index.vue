<template>
    <el-drawer
        :model-value="modelValue"
        direction="rtl"
        size="460px"
        :with-header="false"
        append-to-body
        class="ai-chat-drawer"
        @update:model-value="handleVisibleChange"
    >
        <div class="ai-chat">
            <header class="chat-header">
                <div class="chat-title">
                    <div class="chat-avatar">
                        <el-icon size="18">
                            <ChatDotRound />
                        </el-icon>
                    </div>
                    <div>
                        <div class="title">AI 客服</div>
                        <div class="subtitle">智能解答店铺与订单问题</div>
                    </div>
                </div>
                <div class="header-actions">
                    <el-popover
                        v-model:visible="historyVisible"
                        placement="bottom-end"
                        :width="300"
                        trigger="click"
                        :disabled="actionDisabled"
                    >
                        <template #reference>
                            <button class="icon-action" type="button" title="历史会话"
                                :disabled="actionDisabled">
                                <el-icon><Clock /></el-icon>
                            </button>
                        </template>
                        <div class="history-panel">
                            <div class="history-title">历史会话</div>
                            <div v-if="conversationsLoading" class="history-state">
                                <el-icon class="is-loading"><Loading /></el-icon>
                                <span>加载中...</span>
                            </div>
                            <div v-else-if="!conversations.length" class="history-state">暂无历史会话</div>
                            <div v-else class="history-list">
                                <div v-for="conv in conversations" :key="conv.conversation_id" class="history-item"
                                    :class="{ active: conv.conversation_id === activeConversationId }"
                                    @click="handleSwitchConversation(conv)">
                                    <div class="history-item-title">{{ conv.title || '未命名会话' }}</div>
                                    <div class="history-item-time">{{ formatTime(conv.last_message_at || conv.created_at) }}</div>
                                </div>
                            </div>
                        </div>
                    </el-popover>
                    <button class="icon-action" type="button" title="新会话"
                        :disabled="actionDisabled" @click="handleNewConversation">
                        <el-icon v-if="creatingConversation" class="is-loading"><Loading /></el-icon>
                        <el-icon v-else><Plus /></el-icon>
                    </button>
                    <button class="icon-action" type="button" title="关闭" @click="close">
                        <el-icon><Close /></el-icon>
                    </button>
                </div>
            </header>

            <div ref="messagesRef" class="chat-messages">
                <div v-if="messagesLoading" class="messages-loading">
                    <el-icon class="is-loading"><Loading /></el-icon>
                    <span>加载消息中...</span>
                </div>
                <template v-else>
                    <div v-if="hasMoreHistory && messages.length" class="load-more-wrap">
                        <button class="load-more-btn" type="button" :disabled="loadingMore"
                            @click="loadMoreMessages">
                            <el-icon v-if="loadingMore" class="is-loading"><Loading /></el-icon>
                            <span>{{ loadingMore ? '加载中...' : '加载更早消息' }}</span>
                        </button>
                    </div>

                    <div v-if="!messages.length" class="chat-empty">
                        <div class="empty-icon">
                            <el-icon size="26"><ChatDotRound /></el-icon>
                        </div>
                        <div class="empty-title">你好，我是 AI 客服</div>
                        <div class="empty-desc">可以咨询订单物流、退换货、商品等问题</div>
                    </div>

                    <div v-for="msg in messages" :key="msg.key" class="message-row"
                        :class="msg.role === 'user' ? 'is-user' : 'is-assistant'">
                        <div class="message-bubble" :class="{ 'is-error': msg.isError }">
                            <template v-if="msg.role === 'user'">
                                <div class="message-text">{{ msg.content }}</div>
                            </template>
                            <template v-else>
                                <div v-if="msg.content" class="message-markdown"
                                    v-html="renderMarkdown(msg.content)"></div>
                                <div v-else-if="msg.streaming" class="message-typing">
                                    <span></span><span></span><span></span>
                                </div>
                                <div v-if="msg.error" class="message-error">{{ msg.error }}</div>
                                <div v-if="uniqueCitations(msg.citations).length" class="message-citations">
                                    <span class="citations-label">参考来源：</span>
                                    <span v-for="source in uniqueCitations(msg.citations)" :key="source"
                                        class="citation-item">{{ source }}</span>
                                </div>
                                <div v-if="msg.handoff_required" class="message-handoff">
                                    <el-button v-if="msg.handoff_url" type="primary" size="small"
                                        @click="openHandoff(msg.handoff_url)">
                                        联系人工客服
                                    </el-button>
                                    <span v-else class="handoff-status">已转人工客服</span>
                                </div>
                            </template>
                        </div>
                    </div>
                </template>
            </div>

            <footer class="chat-footer">
                <div class="composer">
                    <el-input
                        v-model="inputText"
                        type="textarea"
                        :autosize="{ minRows: 1, maxRows: 4 }"
                        resize="none"
                        placeholder="请输入你的问题，Enter 发送，Shift+Enter 换行"
                        maxlength="4000"
                        :disabled="sending || conversationsLoading"
                        @keydown="handleKeydown"
                        @compositionstart="isComposing = true"
                        @compositionend="isComposing = false"
                    />
                    <button class="send-btn" type="button" :disabled="!canSend" title="发送" @click="handleSend">
                        <el-icon v-if="sending" class="is-loading"><Loading /></el-icon>
                        <el-icon v-else><Promotion /></el-icon>
                    </button>
                </div>
                <div class="composer-tip">
                    <span>内容由 AI 生成，仅供参考</span>
                    <span>{{ inputText.length }}/4000</span>
                </div>
            </footer>
        </div>
    </el-drawer>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { marked } from 'marked'
import { ChatDotRound, Clock, Plus, Close, Loading, Promotion } from '@element-plus/icons-vue'
import {
    createConversation,
    listConversations,
    getConversationMessages,
    streamChat,
} from '@/api/ai'

const props = defineProps({
    modelValue: {
        type: Boolean,
        default: false,
    },
})

const emit = defineEmits(['update:modelValue'])

// ============================================================
// 常量与工具
// ============================================================
const PAGE_SIZE = 50
const MAX_MESSAGE_LENGTH = 4000
let localKeySeed = 0
const nextKey = (prefix) => `${prefix}-${Date.now()}-${++localKeySeed}`

const escapeHtml = (text = '') => {
    return String(text).replace(/[&<>"']/g, (ch) => {
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
        }
        return map[ch]
    })
}

const isSafeUrl = (url = '') => {
    const value = String(url).trim().toLowerCase()
    return value.startsWith('http://') || value.startsWith('https://') || value.startsWith('mailto:')
}

const ALLOWED_TAGS = new Set([
    'P', 'BR', 'STRONG', 'EM', 'DEL', 'CODE', 'PRE', 'UL', 'OL', 'LI',
    'BLOCKQUOTE', 'A', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
])

// 清理 Markdown 渲染结果，移除脚本/事件属性及不安全的链接协议
const sanitizeHtml = (html) => {
    const template = document.createElement('template')
    template.innerHTML = html

    const walk = (node) => {
        const children = Array.from(node.childNodes)
        for (const child of children) {
            if (child.nodeType === Node.COMMENT_NODE) {
                child.remove()
                continue
            }
            if (child.nodeType !== Node.ELEMENT_NODE) continue

            const tag = child.tagName
            if (!ALLOWED_TAGS.has(tag)) {
                if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META'].includes(tag)) {
                    child.remove()
                } else {
                    child.replaceWith(...Array.from(child.childNodes))
                }
                continue
            }

            for (const attr of Array.from(child.attributes)) {
                const name = attr.name.toLowerCase()
                if (tag === 'A' && name === 'href') {
                    if (!isSafeUrl(attr.value)) {
                        child.removeAttribute('href')
                    }
                } else if ((tag === 'TH' || tag === 'TD') && name === 'align') {
                    // 保留表格对齐属性
                } else if (name !== 'title') {
                    child.removeAttribute(attr.name)
                }
            }

            if (tag === 'A' && child.hasAttribute('href')) {
                child.setAttribute('target', '_blank')
                child.setAttribute('rel', 'noopener noreferrer')
            }
            walk(child)
        }
    }

    walk(template.content)
    return template.innerHTML
}

const markdownRenderer = new marked.Renderer()
markdownRenderer.html = ({ text }) => escapeHtml(text)

const renderMarkdown = (content) => {
    if (!content) return ''
    const html = marked.parse(content, {
        gfm: true,
        breaks: true,
        renderer: markdownRenderer,
    })
    return sanitizeHtml(typeof html === 'string' ? html : escapeHtml(content))
}

const uniqueCitations = (citations) => {
    if (!Array.isArray(citations)) return []
    const seen = new Set()
    const sources = []
    for (const item of citations) {
        const source = typeof item === 'string' ? item : item?.source
        if (source && !seen.has(source)) {
            seen.add(source)
            sources.push(source)
        }
    }
    return sources
}

const formatTime = (value) => {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return String(value)
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
    if (date.toDateString() === now.toDateString()) return time
    return `${date.getMonth() + 1}-${date.getDate()} ${time}`
}

const mapHistoryMessage = (item = {}) => ({
    key: item.id !== undefined && item.id !== null
        ? `h-${item.id}`
        : `h-${item.message_id || nextKey('h')}`,
    id: item.id ?? null,
    message_id: item.message_id || '',
    role: item.role === 'user' ? 'user' : 'assistant',
    content: item.content || '',
    citations: Array.isArray(item.citations) ? item.citations : [],
    handoff_required: !!item.handoff_required,
    handoff_ticket_id: item.handoff_ticket_id || '',
    handoff_url: '',
    created_at: item.created_at || '',
    streaming: false,
    error: '',
    isError: false,
})

// ============================================================
// 状态
// ============================================================
const conversations = ref([])
const conversationsLoading = ref(false)
const activeConversationId = ref('')
const messages = ref([])
const messagesLoading = ref(false)
const hasMoreHistory = ref(false)
const loadingMore = ref(false)
const inputText = ref('')
const sending = ref(false)
const creatingConversation = ref(false)
const historyVisible = ref(false)
const isComposing = ref(false)
const messagesRef = ref(null)

let activeController = null
let messagesRequestSeq = 0
let initialized = false

const actionDisabled = computed(() => sending.value || creatingConversation.value || conversationsLoading.value)
const canSend = computed(() => !actionDisabled.value && inputText.value.trim().length > 0)

// ============================================================
// 滚动
// ============================================================
const scrollToBottom = () => {
    nextTick(() => {
        const el = messagesRef.value
        if (el) el.scrollTop = el.scrollHeight
    })
}

// ============================================================
// 会话与消息加载
// ============================================================
const createAndSelectConversation = async () => {
    const conversation = await createConversation()
    const id = conversation?.conversation_id
    if (!id) {
        throw new Error('创建会话失败，未返回会话 ID')
    }
    conversations.value = [
        conversation,
        ...conversations.value.filter((item) => item.conversation_id !== id),
    ]
    activeConversationId.value = id
    messages.value = []
    hasMoreHistory.value = false
    initialized = true
    return conversation
}

const loadLatestMessages = async (conversationId) => {
    const seq = ++messagesRequestSeq
    messagesLoading.value = true
    hasMoreHistory.value = false
    try {
        const items = await getConversationMessages(conversationId, { limit: PAGE_SIZE })
        if (seq !== messagesRequestSeq || conversationId !== activeConversationId.value) return
        messages.value = items.map(mapHistoryMessage)
        hasMoreHistory.value = items.length >= PAGE_SIZE
        scrollToBottom()
    } catch (err) {
        if (seq !== messagesRequestSeq || conversationId !== activeConversationId.value) return
        if (err?.name === 'AbortError') return
        messages.value = []
        ElMessage.error(err?.message || '获取历史消息失败')
    } finally {
        if (seq === messagesRequestSeq) {
            messagesLoading.value = false
        }
    }
}

const initChat = async () => {
    if (conversationsLoading.value) return
    conversationsLoading.value = true
    try {
        const items = await listConversations(PAGE_SIZE)
        conversations.value = Array.isArray(items) ? items : []

        const activeExists = conversations.value.some(
            (item) => item.conversation_id === activeConversationId.value
        )

        if (activeConversationId.value && activeExists) {
            if (!initialized) {
                initialized = true
                await loadLatestMessages(activeConversationId.value)
            }
            return
        }

        if (activeConversationId.value && !activeExists) {
            activeConversationId.value = ''
            messages.value = []
            initialized = false
        }

        if (!conversations.value.length) {
            await createAndSelectConversation()
            return
        }

        activeConversationId.value = conversations.value[0].conversation_id
        initialized = true
        await loadLatestMessages(activeConversationId.value)
    } catch (err) {
        if (err?.name === 'AbortError') return
        ElMessage.error(err?.message || '获取会话列表失败')
    } finally {
        conversationsLoading.value = false
    }
}

const handleSwitchConversation = async (conv) => {
    if (actionDisabled.value) return
    historyVisible.value = false
    if (!conv?.conversation_id || conv.conversation_id === activeConversationId.value) return

    activeConversationId.value = conv.conversation_id
    initialized = true
    messages.value = []
    await loadLatestMessages(conv.conversation_id)
}

const handleNewConversation = async () => {
    if (actionDisabled.value) return
    creatingConversation.value = true
    try {
        await createAndSelectConversation()
        historyVisible.value = false
        scrollToBottom()
    } catch (err) {
        if (err?.name === 'AbortError') return
        ElMessage.error(err?.message || '创建会话失败')
    } finally {
        creatingConversation.value = false
    }
}

const loadMoreMessages = async () => {
    if (loadingMore.value || messagesLoading.value || !activeConversationId.value) return
    const ids = messages.value
        .map((msg) => Number(msg.id))
        .filter((id) => Number.isFinite(id) && id > 0)
    if (!ids.length) return

    const beforeId = Math.min(...ids)
    const conversationId = activeConversationId.value
    const el = messagesRef.value
    const prevScrollHeight = el?.scrollHeight || 0
    const prevScrollTop = el?.scrollTop || 0

    loadingMore.value = true
    try {
        const items = await getConversationMessages(conversationId, {
            limit: PAGE_SIZE,
            before_id: beforeId,
        })
        if (conversationId !== activeConversationId.value) return

        const existingIds = new Set(
            messages.value
                .filter((msg) => msg.id !== null && msg.id !== undefined)
                .map((msg) => String(msg.id))
        )
        const older = items
            .map(mapHistoryMessage)
            .filter((msg) => msg.id === null || !existingIds.has(String(msg.id)))

        messages.value = [...older, ...messages.value]
        hasMoreHistory.value = items.length >= PAGE_SIZE

        await nextTick()
        if (el) {
            el.scrollTop = el.scrollHeight - prevScrollHeight + prevScrollTop
        }
    } catch (err) {
        if (err?.name === 'AbortError') return
        ElMessage.error(err?.message || '加载更早消息失败')
    } finally {
        loadingMore.value = false
    }
}

// ============================================================
// 发送与流式接收
// ============================================================
const updateConversationAfterSend = (conversationId) => {
    const idx = conversations.value.findIndex((item) => item.conversation_id === conversationId)
    if (idx < 0) return
    const [conv] = conversations.value.splice(idx, 1)
    conversations.value.unshift({
        ...conv,
        last_message_at: new Date().toISOString(),
    })
}

const handleSend = async () => {
    if (actionDisabled.value) return
    const text = inputText.value.trim()
    if (!text) return
    if (text.length > MAX_MESSAGE_LENGTH) {
        ElMessage.warning(`单条消息不能超过 ${MAX_MESSAGE_LENGTH} 字`)
        return
    }

    if (!activeConversationId.value) {
        creatingConversation.value = true
        try {
            await createAndSelectConversation()
        } catch (err) {
            if (err?.name !== 'AbortError') {
                ElMessage.error(err?.message || '创建会话失败')
            }
            creatingConversation.value = false
            return
        }
        creatingConversation.value = false
    }

    const conversationId = activeConversationId.value
    const userMessage = {
        key: nextKey('u'),
        id: null,
        message_id: '',
        role: 'user',
        content: text,
        citations: [],
        handoff_required: false,
        handoff_url: '',
        streaming: false,
        error: '',
        isError: false,
    }
    const assistantMessage = reactive({
        key: nextKey('a'),
        id: null,
        message_id: '',
        role: 'assistant',
        content: '',
        citations: [],
        handoff_required: false,
        handoff_url: '',
        handoff_ticket_id: '',
        streaming: true,
        error: '',
        isError: false,
    })

    messages.value.push(userMessage, assistantMessage)
    inputText.value = ''
    scrollToBottom()

    sending.value = true
    const controller = new AbortController()
    activeController = controller

    try {
        await streamChat(
            { conversation_id: conversationId, message: text },
            {
                signal: controller.signal,
                onEvent: (event, data) => {
                    if (event === 'token') {
                        assistantMessage.content += data?.text || ''
                        scrollToBottom()
                        return
                    }
                    if (event === 'done') {
                        assistantMessage.streaming = false
                        if (!assistantMessage.content && typeof data?.answer === 'string') {
                            assistantMessage.content = data.answer
                        }
                        assistantMessage.message_id = data?.message_id || ''
                        assistantMessage.citations = Array.isArray(data?.citations) ? data.citations : []
                        assistantMessage.handoff_required = !!data?.handoff_required
                        assistantMessage.handoff_url = data?.handoff_url || ''
                        updateConversationAfterSend(conversationId)
                        scrollToBottom()
                        return
                    }
                    if (event === 'error') {
                        const detail = data?.detail || 'AI 服务暂时不可用，请稍后重试'
                        assistantMessage.streaming = false
                        assistantMessage.error = detail
                        assistantMessage.isError = true
                        ElMessage.error(detail)
                        scrollToBottom()
                    }
                },
            }
        )
    } catch (err) {
        assistantMessage.streaming = false
        if (err?.name !== 'AbortError') {
            const message = err?.message || '发送失败，请稍后重试'
            assistantMessage.error = message
            assistantMessage.isError = true
            ElMessage.error(message)
        }
        scrollToBottom()
    } finally {
        if (activeController === controller) {
            activeController = null
        }
        sending.value = false
        scrollToBottom()
    }
}

const handleKeydown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey) return
    if (isComposing.value || event.isComposing) return
    event.preventDefault()
    handleSend()
}

// ============================================================
// 开关与清理
// ============================================================
const handleVisibleChange = (visible) => {
    emit('update:modelValue', visible)
}

const close = () => {
    emit('update:modelValue', false)
}

const abortStream = () => {
    if (activeController) {
        activeController.abort()
        activeController = null
    }
}

const openHandoff = (url) => {
    if (!url) return
    window.open(url, '_blank')
}

watch(
    () => props.modelValue,
    (visible) => {
        if (visible) {
            historyVisible.value = false
            initChat()
        } else {
            abortStream()
            historyVisible.value = false
        }
    },
    { immediate: true }
)

onBeforeUnmount(abortStream)
</script>

<style scoped>
.ai-chat {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: #f5f7fa;
}

.chat-header {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    background: #ffffff;
    border-bottom: 1px solid #e5e6e8;
}

.chat-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.chat-avatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #ffffff;
    background: #0089FA;
}

.title {
    font-size: 16px;
    font-weight: 600;
    color: #1D2129;
    line-height: 1.3;
}

.subtitle {
    margin-top: 2px;
    font-size: 12px;
    color: #86909C;
}

.header-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
}

.icon-action {
    width: 30px;
    height: 30px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: #4E5969;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    transition: background 0.2s, color 0.2s;
}

.icon-action:hover:not(:disabled) {
    background: #F0F7FF;
    color: #0089FA;
}

.icon-action:disabled {
    cursor: not-allowed;
    opacity: 0.45;
}

.history-panel {
    max-height: 360px;
    display: flex;
    flex-direction: column;
}

.history-title {
    font-size: 14px;
    font-weight: 600;
    color: #1D2129;
    padding-bottom: 8px;
    border-bottom: 1px solid #f0f0f0;
}

.history-state {
    padding: 20px 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 13px;
    color: #86909C;
}

.history-list {
    overflow-y: auto;
    margin-top: 4px;
}

.history-item {
    padding: 8px 10px;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.15s;
}

.history-item:hover {
    background: #f5f7fa;
}

.history-item.active {
    background: #F0F7FF;
}

.history-item-title {
    font-size: 13px;
    color: #1D2129;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.history-item.active .history-item-title {
    color: #0089FA;
    font-weight: 500;
}

.history-item-time {
    margin-top: 2px;
    font-size: 12px;
    color: #86909C;
}

.chat-messages {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 16px;
}

.messages-loading {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 13px;
    color: #86909C;
}

.load-more-wrap {
    display: flex;
    justify-content: center;
    margin-bottom: 12px;
}

.load-more-btn {
    border: none;
    background: transparent;
    color: #0089FA;
    font-size: 12px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
}

.load-more-btn:disabled {
    color: #86909C;
    cursor: not-allowed;
}

.chat-empty {
    height: 100%;
    min-height: 260px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: #86909C;
}

.empty-icon {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: #E8F4FF;
    color: #0089FA;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 12px;
}

.empty-title {
    font-size: 16px;
    font-weight: 600;
    color: #1D2129;
}

.empty-desc {
    margin-top: 6px;
    font-size: 13px;
}

.message-row {
    display: flex;
    margin-bottom: 14px;
}

.message-row.is-user {
    justify-content: flex-end;
}

.message-row.is-assistant {
    justify-content: flex-start;
}

.message-bubble {
    max-width: 86%;
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
    line-height: 1.65;
    word-break: break-word;
}

.is-user .message-bubble {
    background: #0089FA;
    color: #ffffff;
    border-top-right-radius: 2px;
}

.is-assistant .message-bubble {
    background: #ffffff;
    color: #1D2129;
    border: 1px solid #e5e6e8;
    border-top-left-radius: 2px;
}

.message-bubble.is-error {
    border-color: #fbc4c4;
    background: #fef0f0;
}

.message-text {
    white-space: pre-wrap;
}

.message-markdown {
    color: #1D2129;
}

.message-markdown :deep(p) {
    margin: 0 0 8px;
}

.message-markdown :deep(p:last-child) {
    margin-bottom: 0;
}

.message-markdown :deep(ul),
.message-markdown :deep(ol) {
    margin: 6px 0;
    padding-left: 20px;
}

.message-markdown :deep(h1),
.message-markdown :deep(h2),
.message-markdown :deep(h3),
.message-markdown :deep(h4),
.message-markdown :deep(h5),
.message-markdown :deep(h6) {
    margin: 10px 0 6px;
    font-size: 15px;
    line-height: 1.5;
}

.message-markdown :deep(a) {
    color: #0089FA;
    word-break: break-all;
}

.message-markdown :deep(code) {
    padding: 1px 4px;
    border-radius: 4px;
    background: #f2f3f5;
    font-size: 12px;
    font-family: Consolas, Monaco, monospace;
}

.message-markdown :deep(pre) {
    margin: 8px 0;
    padding: 10px;
    border-radius: 6px;
    background: #f2f3f5;
    overflow-x: auto;
}

.message-markdown :deep(pre code) {
    padding: 0;
    background: transparent;
}

.message-markdown :deep(blockquote) {
    margin: 8px 0;
    padding: 6px 10px;
    border-left: 3px solid #0089FA;
    background: #F0F7FF;
    color: #4E5969;
}

.message-markdown :deep(table) {
    display: block;
    max-width: 100%;
    overflow-x: auto;
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 13px;
}

.message-markdown :deep(th),
.message-markdown :deep(td) {
    border: 1px solid #e5e6e8;
    padding: 5px 8px;
    text-align: left;
}

.message-markdown :deep(th) {
    background: #f5f7fa;
}

.message-typing {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 2px;
}

.message-typing span {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #A9B2BD;
    animation: typing-bounce 1.2s infinite ease-in-out;
}

.message-typing span:nth-child(2) {
    animation-delay: 0.15s;
}

.message-typing span:nth-child(3) {
    animation-delay: 0.3s;
}

@keyframes typing-bounce {
    0%, 80%, 100% {
        opacity: 0.35;
        transform: translateY(0);
    }
    40% {
        opacity: 1;
        transform: translateY(-3px);
    }
}

.message-error {
    margin-top: 6px;
    color: #f56c6c;
    font-size: 12px;
    line-height: 1.5;
}

.message-citations {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px dashed #e5e6e8;
    font-size: 12px;
    color: #86909C;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
}

.citations-label {
    color: #86909C;
}

.citation-item {
    padding: 1px 6px;
    border-radius: 4px;
    background: #f5f7fa;
    color: #4E5969;
}

.message-handoff {
    margin-top: 10px;
}

.handoff-status {
    font-size: 12px;
    color: #b88230;
    background: #fdf6ec;
    border: 1px solid #f3d19e;
    border-radius: 4px;
    padding: 3px 8px;
    display: inline-block;
}

.chat-footer {
    flex-shrink: 0;
    padding: 10px 14px 12px;
    background: #ffffff;
    border-top: 1px solid #e5e6e8;
}

.composer {
    display: flex;
    align-items: flex-end;
    gap: 8px;
}

.composer :deep(.el-textarea__inner) {
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 14px;
    line-height: 1.5;
    box-shadow: none;
}

.composer :deep(.el-textarea__inner:focus) {
    box-shadow: 0 0 0 1px #0089FA inset;
}

.send-btn {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    border: none;
    border-radius: 8px;
    background: #0089FA;
    color: #ffffff;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    transition: background 0.2s, opacity 0.2s;
}

.send-btn:hover:not(:disabled) {
    background: #0076db;
}

.send-btn:disabled {
    background: #A9B2BD;
    opacity: 0.6;
    cursor: not-allowed;
}

.composer-tip {
    margin-top: 6px;
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: #A9B2BD;
}
</style>

<style>
.ai-chat-drawer .el-drawer__body {
    padding: 0;
    overflow: hidden;
}
</style>
