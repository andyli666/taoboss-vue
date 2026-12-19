const API_BASE = '/api/v1/ai'

const STATUS_MESSAGES = {
    400: '请求参数错误',
    401: '登录已过期，请重新登录',
    404: '会话不存在',
    429: '请求过于频繁，请稍后再试',
    502: 'AI 服务异常',
    503: 'AI 服务未配置',
}

export class AiApiError extends Error {
    constructor(message, status = 0, code = 0) {
        super(message)
        this.name = 'AiApiError'
        this.status = status
        this.code = code
    }
}

const getAuthHeaders = (extra = {}) => {
    const headers = { ...extra }
    const token = localStorage.getItem('token')
    if (token) {
        headers.Authorization = `Bearer ${token}`
    }
    return headers
}

const parseErrorResponse = async (resp) => {
    let data = null
    try {
        data = await resp.json()
    } catch (e) {
        // 响应不是 JSON 时使用状态码兜底文案
    }
    const msg = data?.msg || data?.message || data?.detail || STATUS_MESSAGES[resp.status] || `请求失败（${resp.status}）`
    return new AiApiError(msg, resp.status, data?.code || 0)
}

const aiRequest = async (path, { method = 'GET', body, signal } = {}) => {
    const headers = getAuthHeaders({ Accept: 'application/json' })
    const init = { method, headers, signal }
    if (body !== undefined) {
        if (body instanceof FormData) {
            init.body = body
        } else {
            headers['Content-Type'] = 'application/json'
            init.body = JSON.stringify(body)
        }
    }

    let resp
    try {
        resp = await fetch(`${API_BASE}${path}`, init)
    } catch (err) {
        if (err?.name === 'AbortError') throw err
        throw new AiApiError('网络连接异常，请检查网络设置')
    }

    if (!resp.ok) {
        throw await parseErrorResponse(resp)
    }

    let payload
    try {
        payload = await resp.json()
    } catch (err) {
        throw new AiApiError('响应数据格式错误', resp.status)
    }

    if (payload && Object.prototype.hasOwnProperty.call(payload, 'code') && payload.code !== 0) {
        throw new AiApiError(payload.msg || payload.message || '请求失败', resp.status, payload.code)
    }

    return payload?.data ?? payload
}

// 创建会话
export const createConversation = () => {
    return aiRequest('/conversations', { method: 'POST', body: {} })
}

// 会话列表
export const listConversations = async (limit = 50) => {
    const data = await aiRequest(`/conversations?limit=${encodeURIComponent(limit)}`)
    if (Array.isArray(data)) return data
    return Array.isArray(data?.items) ? data.items : []
}

// 历史消息
export const getConversationMessages = async (conversationId, { limit = 50, before_id } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) })
    if (before_id !== undefined && before_id !== null && before_id !== '') {
        params.set('before_id', String(before_id))
    }
    const data = await aiRequest(
        `/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`
    )
    if (Array.isArray(data)) return data
    return Array.isArray(data?.items) ? data.items : []
}

// 上传知识库文档（仅管理员）
export const uploadKnowledgeDocument = (file, { signal } = {}) => {
    const form = new FormData()
    form.append('file', file)
    return aiRequest('/knowledge/documents', {
        method: 'POST',
        body: form,
        signal,
    })
}

// 查询知识库入库任务状态（仅管理员）
export const getKnowledgeJob = (jobId, { signal } = {}) => {
    return aiRequest(`/knowledge/jobs/${encodeURIComponent(jobId)}`, { signal })
}

// 知识库文档列表（仅管理员）
export const listKnowledgeDocuments = async () => {
    const data = await aiRequest('/knowledge/documents')
    return Array.isArray(data?.documents) ? data.documents : []
}

// 删除知识库文档（仅管理员）
export const deleteKnowledgeDocument = (source) => {
    return aiRequest(`/knowledge/documents?source=${encodeURIComponent(source)}`, {
        method: 'DELETE',
    })
}

// 非流式对话
export const sendChat = ({ conversation_id, message }) => {
    return aiRequest('/chat', {
        method: 'POST',
        body: { conversation_id, message },
    })
}

// 流式对话（SSE over POST）
export const streamChat = async ({ conversation_id, message }, { signal, onEvent } = {}) => {
    let resp
    try {
        resp = await fetch(`${API_BASE}/chat/stream`, {
            method: 'POST',
            headers: getAuthHeaders({
                'Content-Type': 'application/json',
                Accept: 'text/event-stream',
            }),
            body: JSON.stringify({ conversation_id, message }),
            signal,
        })
    } catch (err) {
        if (err?.name === 'AbortError') throw err
        throw new AiApiError('网络连接异常，请检查网络设置')
    }

    if (!resp.ok) {
        throw await parseErrorResponse(resp)
    }
    if (!resp.body) {
        throw new AiApiError('当前浏览器不支持流式响应')
    }

    const reader = resp.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let finished = false

    const processFrame = (rawFrame) => {
        const lines = rawFrame.split(/\r?\n/)
        let event = ''
        const dataLines = []

        for (const line of lines) {
            if (line.startsWith('event:')) {
                event = line.slice(6).trim()
            } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trimStart())
            }
        }

        if (!event || !dataLines.length) return

        const rawData = dataLines.join('\n').trim()
        let data = {}
        if (rawData) {
            try {
                data = JSON.parse(rawData)
            } catch (err) {
                return
            }
        }

        if (event === 'started' || event === 'token') {
            onEvent?.(event, data)
            return
        }
        if (event === 'done') {
            finished = true
            onEvent?.('done', data)
            return
        }
        if (event === 'error') {
            finished = true
            onEvent?.('error', data)
        }
    }

    try {
        while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            let match
            while ((match = /\r?\n\r?\n/.exec(buffer))) {
                const frame = buffer.slice(0, match.index)
                buffer = buffer.slice(match.index + match[0].length)
                processFrame(frame)
                if (finished) {
                    await reader.cancel().catch(() => {})
                    return
                }
            }
        }

        buffer += decoder.decode()
        if (buffer.trim()) {
            processFrame(buffer.trim())
        }
        if (!finished) {
            throw new AiApiError('连接已断开，请重试')
        }
    } catch (err) {
        if (err?.name === 'AbortError' || err instanceof AiApiError) throw err
        throw new AiApiError(err?.message || '流式连接异常，请重试')
    } finally {
        try {
            reader.releaseLock()
        } catch (e) {
            // reader 已释放时忽略
        }
    }
}
