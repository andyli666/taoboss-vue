<template>
    <el-divider content-position="left">修改范围</el-divider>
    <FormShop ref="formShopRef" @form-change="formShopChange" />

    <el-divider content-position="left">修改内容</el-divider>
    <el-form :inline="true" :model="updateContentForm" label-width="auto" style="width:100%">
        <div class="form-group">
            <div class="uniform-row">
                <span class="uniform-label">将</span>
                <el-select v-model="updateContentForm.unifiedPosition" style="width:110px">
                    <el-option label="第一个" value="first" />
                    <el-option label="最后一个" value="last" />
                </el-select>
                <span class="uniform-label">SKU的颜色分类图片改为</span>
                <el-button type="primary" plain size="small" @click="pictureSpaceRef.dialogVisible = true">选择图片</el-button>
                <template v-if="updateContentForm.unifiedValue">
                    <el-image :src="getPictureThumbUrl(updateContentForm.unifiedValue, '120x120')" fit="cover"
                        class="selected-picture" :preview-src-list="[updateContentForm.unifiedValue]" preview-teleported
                        lazy />
                    <el-button link type="danger" @click="updateContentForm.unifiedValue = ''">清除</el-button>
                </template>
                <span v-else class="gray-tip">未选择图片</span>
            </div>
            <div class="rule-tip">从图片空间选择一张图片，预览确认后即可批量替换</div>
        </div>

        <!-- ========== 筛选条件 ========== -->
        <div class="form-group form-group-filter">
            <div class="form-group-title">筛选条件</div>
            <div class="sku-filter-row">
                <span class="sku-filter-label">SKU名称包含</span>
                <el-input v-model="updateContentForm.skuNameContains" placeholder="多个关键字用英文逗号,分隔" clearable
                    style="width:400px" />
                <span class="gray-tip ml-10">（只修改含有关键字的SKU，留空表示全部修改）</span>
            </div>
            <div class="sku-filter-row">
                <span class="sku-filter-label">SKU名称排除</span>
                <el-input v-model="updateContentForm.skuNameExcludes" placeholder="多个关键字用英文逗号,分隔" clearable
                    style="width:400px" />
                <span class="gray-tip ml-10">（排除含有关键字的SKU，留空表示不排除）</span>
            </div>
        </div>

        <!-- ========== 执行方式 ========== -->
        <div class="form-group">
            <div class="form-group-title">执行方式</div>
            <div class="sku-filter-row">
                <el-radio-group v-model="executeForm.executeMode">
                    <el-radio value="immediate">立即修改</el-radio>
                    <el-radio value="scheduled">定时修改</el-radio>
                </el-radio-group>
            </div>
            <template v-if="executeForm.executeMode === 'scheduled'">
                <div class="sku-filter-row">
                    <span class="sku-filter-label">任务执行时间</span>
                    <el-date-picker v-model="executeForm.taskTime" type="datetime" placeholder="请选择任务执行时间"
                        style="width:250px" value-format="YYYY-MM-DD HH:mm:ss" />
                </div>
                <div class="sku-filter-row">
                    <span class="sku-filter-label">重复周期</span>
                    <el-radio-group v-model="executeForm.repeat">
                        <el-radio :value="0">不重复，只执行一次</el-radio>
                        <el-radio :value="1">每天</el-radio>
                        <el-radio :value="2">每周</el-radio>
                        <el-radio :value="3">工作日</el-radio>
                        <el-radio :value="4">周末</el-radio>
                    </el-radio-group>
                </div>
            </template>
        </div>
    </el-form>

    <div class="btn-wrap">
        <el-button type="primary" @click="preview" :loading="loadingPreview">预览修改结果</el-button>
        <el-button type="primary" @click="startUpdate" :disabled="updatableCount === 0">
            {{ executeForm.executeMode === 'scheduled' ? '创建定时任务' : '开始修改' }}
        </el-button>
    </div>

    <el-divider content-position="left">预览修改结果</el-divider>
    <el-table size="small"
        :data="tableDataPreview.slice((currentPagePreview - 1) * pageSizePreview, currentPagePreview * pageSizePreview)"
        width="100%">
        <el-table-column type="index" width="50" label="序号" :index="indexMethodPreview" />
        <el-table-column property="picUrl" label="商品信息" width="350">
            <template #default="scope">
                <div class="textarea-wrap">
                    <div>
                        <a :href="getItemWirelessUrl(scope.row.numIid)" target="_blank">
                            <el-image :src="getPictureThumbUrl(scope.row.picUrl, '60x60')" style="width:60px">
                                <template #error>&nbsp;</template>
                            </el-image>
                        </a>
                    </div>
                    <div class="ml-5 text-gray">
                        <el-row>{{ scope.row.title }}</el-row>
                        <el-row class="item-meta">ID:{{ scope.row.numIid }} 一口价:{{ Number(scope.row.price || 0).toFixed(2) }}
                            状态:{{
                                getApproveStatus(scope.row.approveStatus)
                            }}</el-row>
                    </div>
                </div>
            </template>
        </el-table-column>
        <el-table-column label="SKU" min-width="158">
            <template #default="scope">
                <div v-if="scope.row.newSkus && scope.row.newSkus.length">
                    <div v-for="(sku, idx) in scope.row.newSkus" :key="idx" class="sku-line">
                        <span class="sku-name" :title="sku.propertiesName">{{ sku.propertiesName || 'SKU' }}</span>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="原SKU图片" min-width="110">
            <template #default="scope">
                <div v-if="scope.row.newSkus && scope.row.newSkus.length">
                    <div v-for="(sku, idx) in scope.row.newSkus" :key="idx" class="sku-line">
                        <el-image v-if="sku.originalValue" :src="getPictureThumbUrl(sku.originalValue, '60x60')"
                            fit="cover" class="sku-pic" :preview-src-list="[sku.originalValue]" preview-teleported lazy />
                        <!-- 原图为空：no_image 未设置可恢复 / read_failed 可重新读取 / parse_failed 解析异常不可恢复 -->
                        <template v-else>
                            <el-tooltip :content="sku.originalValueMsg || originalStatusTip(sku.originalValueStatus)"
                                placement="top" :show-after="200">
                                <span class="gray-tip">{{ originalStatusText(sku.originalValueStatus) }}</span>
                            </el-tooltip>
                            <el-button v-if="sku.originalValueStatus === 'read_failed'" link type="primary" size="small"
                                class="ml-5" :loading="retryingNumIid === String(scope.row.numIid)"
                                @click="retryReadOriginal(scope.row)">重新读取</el-button>
                        </template>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="修改后SKU图片" min-width="110">
            <template #default="scope">
                <div v-if="scope.row.newSkus && scope.row.newSkus.length">
                    <div v-for="(sku, idx) in scope.row.newSkus" :key="idx" class="sku-line">
                        <el-image v-if="sku.newValue" :src="getPictureThumbUrl(sku.newValue, '60x60')" fit="cover"
                            class="sku-pic sku-pic-new" :preview-src-list="[sku.newValue]" preview-teleported lazy />
                        <span v-else class="gray-tip">-</span>
                    </div>
                </div>
                <div v-else class="gray-tip">无SKU</div>
            </template>
        </el-table-column>
        <el-table-column label="修改状态" min-width="100">
            <template #default="scope">
                <el-tag v-if="scope.row.hasChange" type="success" size="small">待修改</el-tag>
                <el-tag v-else type="info" size="small">无变化</el-tag>
                <div v-if="!scope.row.hasChange" class="gray-tip">{{ scope.row.skipMsg || 'SKU图片没有变化，将跳过' }}</div>
            </template>
        </el-table-column>
    </el-table>
    <el-pagination @current-change="handleCurrentChangePreview" @size-change="handleSizeChangePreview"
        :current-page="currentPagePreview" v-model:page-size="pageSizePreview" :page-sizes="[10, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper" :total="tableDataPreview.length" size="small" />

    <div class="mt-15">&nbsp;</div>
    <el-divider content-position="left">
        <div class="record-divider-inner">
            修改记录
            <el-tooltip content="刷新修改记录" placement="top">
                <el-icon class="record-refresh" @click="getShopRecord(true)">
                    <Refresh />
                </el-icon>
            </el-tooltip>
        </div>
    </el-divider>
    <el-table size="small" :data="tableDataRecord">
        <el-table-column type="index" width="50" label="序号" />
        <el-table-column property="datetime" label="创建时间" width="150" />
        <el-table-column label="状态" width="80">
            <template #default="scope">
                <el-tag :type="{ pending: 'warning', running: 'primary', complete: 'success', partial: 'warning', failed: 'danger', cancel: 'info' }[scope.row.status] || 'info'"
                    size="small">
                    {{ { pending: '待执行', running: '执行中', complete: '已完成', partial: '部分成功', failed: '已失败', cancel: '已取消' }[scope.row.status] || scope.row.status }}
                </el-tag>
            </template>
        </el-table-column>
        <el-table-column property="updateRangeText" label="修改范围">
            <template #default="scope">
                <div v-html="scope.row.updateRangeText"></div>
            </template>
        </el-table-column>
        <el-table-column property="updateContentText" label="修改内容">
            <template #default="scope">
                <div v-html="scope.row.contentText"></div>
                <div v-if="scope.row.contentImageUrl" class="record-image">
                    <el-image :src="getPictureThumbUrl(scope.row.contentImageUrl, '60x60')" fit="cover" class="record-pic"
                        :preview-src-list="[scope.row.contentImageUrl]" preview-teleported lazy />
                    <el-tooltip content="复制链接" placement="top" :show-after="200">
                        <el-icon class="copy-icon" @click="copyText(scope.row.contentImageUrl)">
                            <Link />
                        </el-icon>
                    </el-tooltip>
                </div>
            </template>
        </el-table-column>
        <el-table-column property="total" label="总数" width="70" />
        <el-table-column property="success" label="成功" width="70" />
        <el-table-column property="fail" label="出错" width="70" />
        <el-table-column property="skip" label="跳过" width="70" />
        <el-table-column label="操作" width="150">
            <template #default="scope">
                <el-button size="small" plain
                    @click="recordId = scope.row.id; shopRecordDetailRef.dialogVisible = true">查看</el-button>
                <el-button v-if="scope.row.status === 'pending'" size="small" plain type="danger"
                    @click="cancelTask(scope.row)">取消</el-button>
            </template>
        </el-table-column>
    </el-table>
    <el-pagination @current-change="handleCurrentChangeRecord" @size-change="handleSizeChangeRecord"
        :current-page="currentPageRecord" v-model:page-size="pageSizeRecord" :page-sizes="[10, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper" :total="totalRecord" size="small">
    </el-pagination>
    <el-dialog v-model="dialogProgressVisible" title="修改进度" width="800" :close-on-click-modal="false"
        @closed="getShopRecord">
        <el-progress :text-inside="true" :stroke-width="26" :percentage="percentage" />
        <div class="percent-tip">
            <div class="progress-stats">
                <span>{{ progressUnit.totalLabel }}：<b>{{ progressStats.total }}</b>{{ progressUnit.suffix }}</span>
                <span class="stat-success">成功：<b>{{ progressStats.success }}</b>{{ progressUnit.suffix }}</span>
                <span class="stat-fail">失败：<b>{{ progressStats.fail }}</b>{{ progressUnit.suffix }}</span>
                <span class="stat-skip">跳过：<b>{{ progressStats.skip }}</b>{{ progressUnit.suffix }}</span>
            </div>
            <div>{{ saveCompleteMsg }}</div>
            <div v-if="currentTaskId" class="task-bg-tip">
                任务后台执行中，关闭页面不会中断，重新进入本页面可继续查看进度
            </div>
        </div>
        <template #footer>
            <div class="dialog-footer">
                <el-button v-if="!currentTaskId" type="primary"
                    @click="dialogProgressVisible = false">确定</el-button>
            </div>
        </template>
    </el-dialog>
    <SkuImageShopDetail ref="shopRecordDetailRef" :recordId="recordId" @task-created="handleTaskCreated" />
    <PictureSpace ref="pictureSpaceRef" @get-selection-picture="handlePictureSelected" />
</template>

<script setup>
import { onMounted, onUnmounted, ref, useTemplateRef, reactive, computed, watch } from 'vue'
import FormShop from '../components/FormShop.vue'
import SkuImageShopDetail from './SkuImageShopDetail.vue'
import PictureSpace from '@/components/PictureSpace.vue'
import { getItemWirelessUrl, getApproveStatus, getPictureThumbUrl, copyText } from '@/utils/index'
import request from '@/utils/request'
import { useIndexMethod } from '@/composables/useIndexMethod'
import { Refresh, Link } from '@element-plus/icons-vue'

const props = defineProps({
    quotaStatus: { type: Object, required: true }
})
const emit = defineEmits(['refreshQuota'])

// 修改内容表单
const updateContentForm = reactive({
    unifiedPosition: 'first',
    unifiedValue: '', // 图片URL，提交给后端的就是这个URL
    skuNameContains: '',
    skuNameExcludes: ''
})

const executeForm = reactive({
    executeMode: 'immediate',
    taskTime: '',
    repeat: 0
})

// 图片空间选择
const pictureSpaceRef = useTemplateRef('pictureSpaceRef')
const handlePictureSelected = (url) => {
    updateContentForm.unifiedValue = url || ''
}

// 修改内容检查
const checkUpdateContent = () => {
    if (!updateContentForm.unifiedValue) {
        ElMessage.error('请选择要修改成的SKU图片')
        return false
    }
    return true
}

// 统一提交给后端的修改内容（图片URL放在 unifiedValue）
// recordOriginal 固定为 true：记录原图才能恢复；关闭后任务更快但不可恢复
const buildUpdateContent = () => {
    return { ...updateContentForm, unifiedEnable: true, recordOriginal: true }
}

// 预览
const loadingPreview = ref(false)
const formShopRef = useTemplateRef('formShopRef')
const tableDataPreview = ref([])

async function preview() {
    if (loadingPreview.value) {
        return
    }
    if (!checkUpdateContent()) {
        return
    }
    loadingPreview.value = true
    try {
        // 后端需逐个商品读取原图，商品越多越慢，单独放宽预览超时（不低于全局 60s 配置）
        const response = await request.post('/api/v1/batch-update-sku-image/preview', {
            filterForm: formShopRef.value.form,
            updateContentForm: buildUpdateContent()
        }, { timeout: 120000 })
        loadingPreview.value = false
        if (response.data.code === 0) {
            // hasChange / skipMsg 由后端返回（无SKU、非颜色属性、未命中SKU 均有说明）
            tableDataPreview.value = response.data.data.rows || []
            currentPagePreview.value = 1
            if (tableDataPreview.value.length === 0) {
                ElMessage.warning('没有符合条件的商品')
            }
        } else {
            ElMessage.error(response.data.msg || '预览失败')
        }
    } catch (error) {
        // 错误已由 request.js 拦截器提示，避免重复弹
        loadingPreview.value = false
    }
}

// 原图为空时的状态展示（originalValueStatus：ok / no_image / read_failed / parse_failed）
const originalStatusText = (status) => ({
    no_image: '未设置',
    read_failed: '读取失败',
    parse_failed: '读取异常'
}[status] || '—')

// 原图为空落库后：no_image 后端可恢复为无图状态，其余状态 recoverable 为 false
const originalStatusTip = (status) => ({
    no_image: '该颜色分类未设置图片，修改后可通过「恢复」还原为无图片状态',
    read_failed: '读取原图失败（淘宝接口异常），可点「重新读取」重试；修改后无法恢复',
    parse_failed: '解析商品属性失败，原图未取到，修改后无法恢复'
}[status] || '未获取到原图，修改后无法恢复')

// 读取失败可重试：重新调用预览接口，用最新结果替换该行
const retryingNumIid = ref('')
const retryReadOriginal = async (row) => {
    if (retryingNumIid.value) {
        return
    }
    retryingNumIid.value = String(row.numIid)
    try {
        const response = await request.post('/api/v1/batch-update-sku-image/preview', {
            filterForm: formShopRef.value.form,
            updateContentForm: buildUpdateContent()
        }, { timeout: 120000 })
        if (response.data.code === 0) {
            const fresh = (response.data.data.rows || []).find(item => String(item.numIid) === String(row.numIid))
            const index = tableDataPreview.value.findIndex(item => String(item.numIid) === String(row.numIid))
            if (!fresh || index < 0) {
                ElMessage.warning('未重新读取到该商品，请重新预览')
                return
            }
            tableDataPreview.value.splice(index, 1, fresh)
            ElMessage.success('原图已重新读取')
        } else {
            ElMessage.error(response.data.msg || '重新读取原图失败')
        }
    } catch (error) {
        // 错误已由 request.js 拦截器提示，避免重复弹
    } finally {
        retryingNumIid.value = ''
    }
}

const currentPagePreview = ref(1)
const pageSizePreview = ref(10)
const handleCurrentChangePreview = (val) => {
    currentPagePreview.value = val
}
const handleSizeChangePreview = (val) => {
    pageSizePreview.value = val
}

const indexMethodPreview = (index) => {
    const { newIndex } = useIndexMethod(index, currentPagePreview, pageSizePreview)
    return newIndex.value
}

// 修改内容改变时需重新预览
watch(updateContentForm, () => {
    tableDataPreview.value = []
}, { deep: true })

const formShopChange = () => {
    tableDataPreview.value = []
}

// 开始修改
const dialogProgressVisible = ref(false)
const percentage = ref(0)
const saveCompleteMsg = ref('')
const progressStats = reactive({ total: 0, success: 0, fail: 0, skip: 0, unit: 'item' })

// 进度口径：row=明细行（条），item=商品（个商品）；每次以接口响应为准，不缓存上一次的值
const progressUnit = computed(() => {
    const isRow = progressStats.unit === 'row'
    return { isRow, totalLabel: isRow ? '总明细' : '总商品', suffix: isRow ? ' 条' : '' }
})

const resetProgress = () => {
    percentage.value = 0
    saveCompleteMsg.value = ''
    progressStats.total = 0
    progressStats.success = 0
    progressStats.fail = 0
    progressStats.skip = 0
    progressStats.unit = 'item'
}

const startUpdate = () => {
    if (updatableCount.value === 0) {
        ElMessage.error('没有可修改商品')
        return
    }
    if (!checkUpdateContent()) {
        return
    }

    if (executeForm.executeMode === 'scheduled') {
        if (!executeForm.taskTime) {
            ElMessage.error('请选择任务执行时间')
            return
        }
        const taskTime = new Date(executeForm.taskTime)
        const now = new Date()
        if (taskTime <= now) {
            ElMessage.error('任务执行时间必须晚于当前时间')
            return
        }
        const repeatText = { 0: '不重复', 1: '每天', 2: '每周', 3: '工作日', 4: '周末' }[executeForm.repeat]
        let msg = `即将创建定时任务：<br />`
        msg += `执行时间：<span class="h-b">${executeForm.taskTime}</span><br />`
        msg += `重复周期：<span class="h-b">${repeatText}</span><br />`
        msg += `修改商品数：<span class="h-b">${updatableCount.value}</span> 个<br />`
        if (unrecoverableSkuCount.value > 0) {
            msg += `其中 <span class="h-b">${unrecoverableSkuCount.value}</span> 个SKU原图未获取到，修改后无法一键恢复<br />`
        }
        msg += `确定创建？`
        ElMessageBox.confirm(msg, '提示', {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'info',
            dangerouslyUseHTMLString: true
        }).then(() => {
            doCreateScheduledTask()
        }).catch(() => { })
        return
    }

    let msg = '即将修改<span class="h-b">' + updatableCount.value + '</span>个商品SKU图片'
    if (props.quotaStatus.dailyLimit > 0) {
        msg += '，批量改SKU图片今日限额<span class="h-b">' + props.quotaStatus.dailyLimit + '</span>个'
        msg += '，已用<span class="h-b">' + props.quotaStatus.dailyUsed + '</span>'
        msg += '，剩余<span class="h-b">' + props.quotaStatus.dailyRemain + '</span>'
        if (props.quotaStatus.dailyRemain < updatableCount.value) {
            msg += '，剩余额度不够本次修改'
            ElMessageBox.alert(msg, '提示', { dangerouslyUseHTMLString: true })
            return
        }
    } else {
        msg += '，今日不限量'
    }
    if (unrecoverableSkuCount.value > 0) {
        msg += '，其中<span class="h-b">' + unrecoverableSkuCount.value + '</span>个SKU原图未获取到，修改后无法一键恢复'
    }
    msg += '，确定保存修改？'
    ElMessageBox.confirm(msg, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'info',
        width: 560,
        dangerouslyUseHTMLString: true
    }).then(() => {
        doStartUpdate()
    }).catch(() => { })
}

// 可修改商品数（hasChange 的行），按钮置灰与提交校验共用
const updatableCount = computed(() => tableDataPreview.value.filter(val => val.hasChange).length)

// 待修改商品里原图无法恢复的 SKU 数（no_image 后端可恢复，不计入）：提交前提示
const unrecoverableSkuCount = computed(() => tableDataPreview.value
    .filter(val => val.hasChange)
    .reduce((sum, val) => sum + (val.newSkus || [])
        .filter(sku => !sku.originalValue && sku.originalValueStatus !== 'no_image').length, 0))

const currentTaskId = ref(null)
const pollTimer = ref(null)

const stopPolling = () => {
    if (pollTimer.value) {
        clearInterval(pollTimer.value)
        pollTimer.value = null
    }
}

const startPolling = (taskId) => {
    stopPolling()
    pollTimer.value = setInterval(async () => {
        try {
            const response = await request.get('/api/v1/batch-update-sku-image/task-progress', {
                params: { task_id: taskId }
            })
            const data = response.data.data
            // 口径每次以响应为准：row=明细行（条），item 或字段缺失=商品（兼容旧版本）
            const isRow = data.unit === 'row'
            progressStats.unit = isRow ? 'row' : 'item'
            progressStats.total = data.total || 0
            progressStats.success = data.success || 0
            progressStats.fail = data.fail || 0
            progressStats.skip = data.skip || 0
            // 明细行口径下进度按 (success+fail) / total 计算
            const rowPercentage = progressStats.total > 0
                ? Math.min(100, Math.round((progressStats.success + progressStats.fail) / progressStats.total * 100))
                : 0
            if (data.status === 'running') {
                percentage.value = isRow ? rowPercentage : data.progress
            } else if (data.status === 'complete') {
                percentage.value = 100
                saveCompleteMsg.value = data.message
                stopPolling()
                currentTaskId.value = null
                getShopRecord()
                emit('refreshQuota')
            } else if (data.status === 'error') {
                percentage.value = isRow ? rowPercentage : data.progress
                saveCompleteMsg.value = data.message
                stopPolling()
                currentTaskId.value = null
                getShopRecord()
                emit('refreshQuota')
            }
        } catch (error) {
            console.error('查询任务进度失败:', error)
        }
    }, 2000)
}

const doStartUpdate = async () => {
    resetProgress()
    dialogProgressVisible.value = true
    try {
        const response = await request.post('/api/v1/batch-update-sku-image/create-task', {
            filterForm: formShopRef.value.form,
            updateContentForm: buildUpdateContent()
        })
        if (response.data.code === 0) {
            currentTaskId.value = response.data.data.taskId
            getShopRecord()
            startPolling(response.data.data.taskId)
        } else {
            dialogProgressVisible.value = false
            ElMessage.error(response.data.msg || '任务创建失败')
        }
    } catch (error) {
        // 错误已由 request.js 拦截器提示，避免重复弹
        dialogProgressVisible.value = false
    }
}

const handleTaskCreated = (taskId) => {
    resetProgress()
    dialogProgressVisible.value = true
    currentTaskId.value = taskId
    getShopRecord()
    startPolling(taskId)
}

const doCreateScheduledTask = async () => {
    try {
        const response = await request.post('/api/v1/batch-update-sku-image/create-scheduled-task', {
            filterForm: formShopRef.value.form,
            updateContentForm: {
                ...buildUpdateContent(),
                executeMode: 'scheduled',
                taskTime: executeForm.taskTime,
                repeat: executeForm.repeat
            }
        })
        if (response.data.code === 0) {
            ElMessageBox.alert('定时任务创建成功', '提示', {
                type: 'success',
                callback: () => {
                    tableDataPreview.value = []
                    getShopRecord()
                }
            })
        } else {
            ElMessage.error(response.data.msg || '创建失败')
        }
    } catch (error) {
        // 错误已由 request.js 拦截器提示，避免重复弹
    }
}

// 获取范围修改记录（分页）
const tableDataRecord = ref([])
const currentPageRecord = ref(1)
const pageSizeRecord = ref(10)
const totalRecord = ref(0)
// 修改内容里带图片URL时，拆出图片单独展示，文字中不再显示长链接
const RECORD_IMAGE_URL_RE = /https?:\/\/[^\s"'<>]+?\.(?:jpg|jpeg|png|gif|webp)(?:\?[^\s"'<>]*)?/i

const decorateRecord = (row) => {
    const text = String(row.updateContentText || '')
    const imageUrl = text.match(RECORD_IMAGE_URL_RE)?.[0] || ''
    return {
        ...row,
        contentText: imageUrl ? text.replace(imageUrl, '').trim() : text,
        contentImageUrl: imageUrl
    }
}

const getShopRecord = (showSuccess = false) => {
    request.post('/api/v1/batch-update-sku-image/get-shop-record', {
        page: currentPageRecord.value,
        pageSize: pageSizeRecord.value
    }).then(response => {
        tableDataRecord.value = (response.data.data.rows || []).map(decorateRecord)
        totalRecord.value = response.data.data.total || 0
        const hasActive = (response.data.data.activeCount || 0) > 0
        if (hasActive) {
            startRecordTimer()
        } else {
            stopRecordTimer()
        }
        if (showSuccess) {
            ElMessage.success('修改记录已刷新')
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹
    })
}
const handleCurrentChangeRecord = (val) => {
    currentPageRecord.value = val
    getShopRecord()
}
const handleSizeChangeRecord = () => {
    currentPageRecord.value = 1
    getShopRecord()
}

// 取消任务（仅待执行的任务可取消，执行中的任务需等其跑完）
const cancelTask = (row) => {
    ElMessageBox.confirm('确定取消该任务吗？取消后任务不再执行。', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '再想想',
        type: 'warning'
    }).then(() => {
        doCancelTask(row.id)
    }).catch(() => { })
}

const doCancelTask = (taskId) => {
    request.post('/api/v1/batch-update-sku-image/cancel-task', {
        taskId: taskId
    }).then(response => {
        if (response.data.code === 0) {
            ElMessage.success('任务已取消')
            // 取消的正是当前进度弹窗里跟踪的任务，停止轮询并提示
            if (currentTaskId.value == taskId) {
                stopPolling()
                currentTaskId.value = null
                saveCompleteMsg.value = '任务已取消'
            }
            getShopRecord()
        } else {
            ElMessage.error(response.data.msg || '取消失败')
            // 失败多半是任务已被开始执行（不可取消），刷新列表让状态同步
            getShopRecord()
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹
    })
}

const recordId = ref()
const shopRecordDetailRef = useTemplateRef('shopRecordDetailRef')

let recordTimer = null

const startRecordTimer = () => {
    if (recordTimer) return
    recordTimer = setInterval(() => {
        if (!document.hidden) getShopRecord()
    }, 30000)
}

const stopRecordTimer = () => {
    if (recordTimer) {
        clearInterval(recordTimer)
        recordTimer = null
    }
}

onMounted(() => {
    getShopRecord()
})

onUnmounted(() => {
    stopPolling()
    stopRecordTimer()
})

defineExpose({ getShopRecord })
</script>

<style scoped>
.record-divider-inner {
    display: flex;
    align-items: center;
    gap: 8px;
}

.record-refresh {
    cursor: pointer;
    color: #909399;
    transition: color 0.2s;
}

.record-refresh:hover {
    color: #409eff;
}

.el-pagination {
    margin-top: 15px;
}

.textarea-wrap {
    display: flex;
    align-items: center;
}

.btn-wrap {
    display: flex;
    justify-content: center;
}

.btn-wrap .el-button:first-of-type {
    margin-left: -100px;
}

.btn-wrap .el-button+.el-button {
    margin-left: 50px;
}

.percent-tip {
    margin-top: 10px;
    line-height: 2em;
}

.progress-stats {
    display: flex;
    gap: 24px;
}

.progress-stats .stat-success b {
    color: #67c23a;
}

.progress-stats .stat-fail b {
    color: #f56c6c;
}

.progress-stats .stat-skip b {
    color: #909399;
}

.task-bg-tip {
    color: #909399;
    font-size: 12px;
    margin-top: 8px;
}

.dialog-footer {
    padding-right: 15px;
}

.form-group {
    margin-bottom: 15px;
    padding: 10px 0;
    border-bottom: 1px dashed #ebeef5;
}

.form-group:last-child {
    border-bottom: none;
}

.form-group-title {
    color: #303133;
    margin-bottom: 10px;
    font-size: 14px;
}

.uniform-row {
    display: flex;
    align-items: center;
    gap: 5px;
    padding-left: 20px;
    margin-bottom: 10px;
}

.uniform-label {
    font-size: 13px;
    color: #606266;
}

.selected-picture {
    width: 60px;
    height: 60px;
    margin-left: 5px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
}

.rule-tip {
    color: #909399;
    font-size: 12px;
    padding-left: 20px;
}

.sku-filter-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    padding-left: 20px;
    margin-bottom: 10px;
}

.sku-filter-row:last-child {
    margin-bottom: 0;
}

.sku-filter-label {
    display: inline-block;
    color: #606266;
    font-size: 14px;
    flex-shrink: 0;
    text-align: left;
}

/* 筛选条件组内容比组标题小一号，弱化层级 */
.form-group-filter .sku-filter-label {
    font-size: 13px;
}

.form-group-filter :deep(.el-input) {
    font-size: 13px;
}

.sku-line {
    display: flex;
    align-items: center;
    min-height: 50px;
    line-height: 1.6;
    font-size: 12px;
    color: #606266;
}

/* SKU 名称单行截断，保证与右侧原图/新图逐行对齐 */
.sku-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sku-pic {
    width: 48px;
    height: 48px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    vertical-align: middle;
    flex-shrink: 0;
}

/* 修改后图片沿用批量修改的橙色高亮规范 */
.sku-pic-new {
    border-color: #FF9900;
}

.item-meta {
    font-size: 12px;
    color: #909399;
}

/* 修改记录里的图片：缩略图 + 复制链接按钮 */
.record-image {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
}

.record-pic {
    width: 48px;
    height: 48px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
    flex-shrink: 0;
}

.copy-icon {
    color: #909399;
    cursor: pointer;
    transition: color 0.2s;
}

.copy-icon:hover {
    color: #409eff;
}

.gray-tip {
    color: #909399;
    font-size: 12px;
}

.ml-5 {
    margin-left: 5px;
}

.ml-10 {
    margin-left: 10px;
}

.mt-15 {
    margin-top: 15px;
}

.h-b {
    font-weight: bold;
    color: #409EFF;
}

.text-gray {
    color: #909399;
}
</style>
