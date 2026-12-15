<template>
    <el-divider content-position="left">修改范围</el-divider>
    <FormShop ref="formShopRef" @form-change="formShopChange" />

    <el-divider content-position="left">修改内容</el-divider>
    <el-alert class="cat-prop-tip" type="warning" :closable="false" show-icon
        title="只能修改和模板商品相同类目的商品，请先选择或输入模板商品id，然后获取可修改属性" />

    <el-form :inline="true" label-width="auto" class="template-form">
        <el-form-item label="模板商品">
            <el-input v-model="templateNumIid" placeholder="请选择商品或输入商品id" clearable style="width:300px"
                @input="handleTemplateInput" />
            <el-button plain size="small" class="ml-5" @click="itemSelectVisible = true">选择模板商品</el-button>
            <el-button type="primary" size="small" class="ml-5" :loading="schemaLoading" @click="fetchProps">
                获取属性
            </el-button>
        </el-form-item>
    </el-form>
    <div v-if="templateTitle" class="template-title">
        模板商品：{{ templateTitle }}
    </div>

    <div v-if="schemaLoaded" class="cat-prop-panel">
        <div class="cat-prop-summary">
            已获取 <b>{{ propsState.length }}</b> 个可修改属性
            <template v-if="categoryName">（类目：{{ categoryName }}）</template>，
            已勾选 <b>{{ selectedProps.length }}</b> 个
        </div>
        <div v-if="propsState.length" class="cat-prop-grid">
            <div v-for="p in visibleProps" :key="p.id" class="cat-prop-item">
                <div class="cat-prop-head">
                    <el-checkbox v-model="p.checked" :disabled="p.readOnly" size="small">
                        <span v-if="p.required" class="required-star">*</span>{{ p.name }}
                    </el-checkbox>
                    <el-tooltip v-if="p.tip" :content="p.tip" placement="top" :show-after="200">
                        <el-icon class="tip-icon">
                            <QuestionFilled />
                        </el-icon>
                    </el-tooltip>
                    <span v-if="p.readOnly" class="readonly-tag">只读</span>
                </div>
                <div class="cat-prop-control">
                    <template v-if="p.type === 'singleCheck'">
                        <!-- 城市：只能从下拉选择（可搜索），值为城市名（淘宝接受城市名称提交） -->
                        <template v-if="p.name === '城市'">
                            <el-select v-model="p.value" :disabled="!p.checked || isAttrDisabled(p)"
                                placeholder="请选择城市" clearable filterable style="width:100%">
                                <el-option v-for="opt in cityOptions" :key="opt.value" :label="opt.label"
                                    :value="opt.value" />
                            </el-select>
                        </template>
                        <!-- 品牌等声明支持自定义输入的单选属性：可直接输入名称，输入即生效（失焦或选中候选项时落库） -->
                        <template v-else-if="p.allowCustomInput">
                            <el-autocomplete :model-value="getInputText(p)"
                                :disabled="!p.checked || isAttrDisabled(p)"
                                :fetch-suggestions="(query, cb) => fetchPropSuggestions(p, query, cb)"
                                :debounce="0" value-key="label" placeholder="请选择或直接输入"
                                clearable style="width:100%"
                                @update:model-value="(val) => handleCustomInput(p, val)"
                                @select="(item) => handleCustomSelect(p, item)"
                                @blur="commitCustomInput(p)">
                                <template #default="{ item }">
                                    <span>{{ item.label }}</span>
                                </template>
                            </el-autocomplete>
                            <!-- <div v-if="isCustomValue(p)" class="prop-tip">
                                将按自定义值提交：{{ p.value }}
                            </div> -->
                        </template>
                        <template v-else>
                            <!-- 只能在候选里选一项：输入内容用于过滤全量选项，下拉只渲染命中的前 30 条 -->
                            <el-select v-model="p.value" :disabled="!p.checked || isAttrDisabled(p)"
                                placeholder="请选择" clearable filterable
                                :filter-method="(query) => handlePropFilter(p, query)" style="width:100%">
                                <el-option v-for="opt in getPropOptions(p)" :key="opt.value" :label="opt.label"
                                    :value="opt.value" />
                            </el-select>
                        </template>
                    </template>
                    <template v-else-if="p.type === 'multiCheck'">
                        <el-select v-model="p.value" :disabled="!p.checked || isAttrDisabled(p)"
                            placeholder="请选择"
                            clearable filterable multiple collapse-tags collapse-tags-tooltip style="width:100%"
                            :multiple-limit="getMaxInputNum(p)">
                            <el-option v-for="opt in p.options" :key="opt.value" :label="opt.label"
                                :value="opt.value" />
                        </el-select>
                    </template>
                    <template v-else-if="p.type === 'multiInput'">
                        <el-input v-model="p.value" type="textarea" :rows="2"
                            :disabled="!p.checked || isAttrDisabled(p)" placeholder="请输入" />
                    </template>
                    <template v-else>
                        <div class="input-with-unit">
                            <el-input v-model="p.value" :disabled="!p.checked || isAttrDisabled(p)" placeholder="请输入"
                                clearable />
                            <span v-if="p.unit" class="unit-text">{{ p.unit }}</span>
                        </div>
                    </template>
                    <div v-if="getRuleHint(p)" class="prop-tip">{{ getRuleHint(p) }}</div>
                </div>
            </div>
        </div>
        <el-empty v-else description="该商品暂无可修改的类目属性" :image-size="80" />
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

    <!-- ========== 自动恢复 ========== -->
    <div class="form-group">
        <div class="form-group-title">自动恢复</div>
        <div class="sku-filter-row">
            <span class="sku-filter-label">修改后自动恢复原属性</span>
            <el-switch v-model="restoreForm.enabled" />
            <span class="gray-tip ml-5">任务修改完成后延迟一段时间自动改回原属性，恢复不计入当日修改配额</span>
        </div>
        <div v-if="restoreForm.enabled" class="sku-filter-row">
            <span class="sku-filter-label">修改完成</span>
            <el-input-number v-model="restoreForm.delayValue" :min="1" :max="delayMax" :step="1"
                controls-position="right" style="width:120px" />
            <el-select v-model="restoreForm.delayUnit" style="width:90px">
                <el-option label="分钟" value="minute" />
                <el-option label="小时" value="hour" />
                <el-option label="天" value="day" />
            </el-select>
            <span class="sku-filter-label">后自动改回原属性</span>
            <span class="gray-tip ml-5">最长 30 天；循环任务的恢复时间需早于下次执行时间</span>
        </div>
    </div>

    <div class="btn-wrap">
        <el-button type="primary" @click="preview" :loading="loadingPreview">预览修改结果</el-button>
        <el-button type="primary" @click="startUpdate" :disabled="updatableCount === 0 && executeForm.executeMode !== 'scheduled'">
            {{ executeForm.executeMode === 'scheduled' ? '创建定时任务' : '开始修改' }}
        </el-button>
    </div>

    <el-divider content-position="left">预览修改结果</el-divider>
    <el-table size="small"
        :data="tableDataPreview.slice((currentPagePreview - 1) * pageSizePreview, currentPagePreview * pageSizePreview)"
        width="100%">
        <el-table-column type="index" width="55" label="序号" :index="indexMethodPreview" />
        <el-table-column property="picUrl" label="商品信息" width="350">
            <template #default="scope">
                <div class="textarea-wrap">
                    <div>
                        <a :href="getItemWirelessUrl(scope.row.numIid)" target="_blank">
                            <el-image :src="scope.row.picUrl + '_60x60.jpg'" style="width:60px">
                                <template #error>&nbsp;</template>
                            </el-image>
                        </a>
                    </div>
                    <div class="ml-5 text-gray">
                        <el-row>{{ scope.row.title }}</el-row>
                        <el-row>ID:{{ scope.row.numIid }} 状态:{{
                            getApproveStatus(scope.row.approveStatus)
                            }}</el-row>
                    </div>
                </div>
            </template>
        </el-table-column>
        <!-- <el-table-column property="categoryName" label="所属类目" width="170">
            <template #default="scope">
                <div class="text-gray">{{ scope.row.categoryName || '-' }}</div>
            </template>
        </el-table-column> -->
        <el-table-column label="修改属性" min-width="280">
            <template #default="scope">
                <div v-if="scope.row.changes && scope.row.changes.length">
                    <div v-for="(change, index) in scope.row.changes" :key="index" class="change-line">
                        <span class="change-name">{{ change.propName }}：</span>
                        <span class="text-gray">{{ change.oldValue || '空' }}</span>
                        <span class="change-arrow">→</span>
                        <span class="h">{{ change.newValue || '空' }}</span>
                    </div>
                </div>
                <div v-else class="text-gray">-</div>
                <div v-if="!scope.row.hasChange" class="gray-tip">
                    {{ executeForm.executeMode === 'scheduled' ? '暂无变化，到点执行时会按当时属性重新计算' : (scope.row.skipMsg || '属性没有变化，将跳过') }}
                </div>
            </template>
        </el-table-column>
        <el-table-column label="修改状态" width="100">
            <template #default="scope">
                <el-tag v-if="scope.row.hasChange" type="success" size="small">待修改</el-tag>
                <el-tag v-else type="info" size="small">无变化</el-tag>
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
                <el-tag v-if="scope.row.phase === 'restore'"
                    :type="scope.row.status === 'running' ? 'primary' : 'warning'" size="small">
                    {{ scope.row.status === 'running' ? '恢复中' : '待恢复' }}
                </el-tag>
                <el-tag v-else
                    :type="{ pending: 'warning', running: 'primary', complete: 'success', partial: 'warning', failed: 'danger', cancel: 'info' }[scope.row.status] || 'info'"
                    size="small">
                    {{ {
                        pending: '待执行', running: '执行中', complete: '已完成', partial: '部分成功', failed: '已失败', cancel: '已取消'
                    }[scope.row.status] || scope.row.status }}
                </el-tag>
            </template>
        </el-table-column>
        <el-table-column label="自动恢复" width="210">
            <template #default="scope">
                <template v-if="scope.row.autoRestore">
                    <div v-if="scope.row.phase === 'restore'">
                        <div class="h">{{ scope.row.status === 'running' ? '正在恢复原属性' : '待恢复' }}</div>
                        <div v-if="scope.row.nextRunTime" class="gray-tip">
                            下次恢复：{{ scope.row.nextRunTime }}
                            <span v-if="scope.row.status === 'pending'">（{{ restoreRemainingText(scope.row.nextRunTime) }}）</span>
                        </div>
                    </div>
                    <div v-else-if="scope.row.phase === 'modify'">
                        <div class="h">{{ scope.row.status === 'running' ? '正在修改属性' : '待修改' }}</div>
                        <div v-if="scope.row.nextRunTime" class="gray-tip">下次执行：{{ scope.row.nextRunTime }}</div>
                    </div>
                    <div v-else-if="scope.row.restoreError" class="red">{{ scope.row.restoreError }}</div>
                    <div v-else-if="scope.row.status === 'complete'" class="gray-tip">已恢复原属性</div>
                    <div v-else-if="scope.row.status === 'cancel'" class="gray-tip">已取消，可到明细中恢复</div>
                    <div v-else class="text-gray">-</div>
                </template>
                <span v-else class="text-gray">-</span>
            </template>
        </el-table-column>
        <el-table-column property="updateRangeText" label="修改范围" width="100">
            <template #default="scope">
                <div v-html="scope.row.updateRangeText"></div>
            </template>
        </el-table-column>
        <el-table-column property="updateContentText" label="修改内容">
            <template #default="scope">
                <div v-html="scope.row.updateContentText"></div>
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

    <el-dialog v-model="dialogProgressVisible" :title="currentPhase === 'restore' ? '恢复进度' : '修改进度'" width="800" :close-on-click-modal="false"
        @closed="getShopRecord">
        <el-progress :text-inside="true" :stroke-width="26" :percentage="percentage" />
        <div class="percent-tip">
            <div class="progress-stats">
                <span>{{ progressUnit.totalLabel }}：<b>{{ progressStats.total }}</b>{{ progressUnit.suffix }}</span>
                <span class="stat-success">成功：<b>{{ progressStats.success }}</b>{{ progressUnit.suffix }}</span>
                <span class="stat-fail">失败：<b>{{ progressStats.fail }}</b>{{ progressUnit.suffix }}</span>
                <span class="stat-skip">跳过：<b>{{ progressStats.skip }}</b>{{ progressUnit.suffix }}</span>
            </div>
            <div v-if="currentPhase === 'restore'" class="gray-tip">当前为恢复原属性阶段，恢复不计入当日修改配额</div>
            <div>{{ saveCompleteMsg }}</div>
            <div v-if="currentTaskId" class="task-bg-tip">
                任务后台执行中，关闭页面不会中断，重新进入本页面可继续查看进度
            </div>
        </div>
        <template #footer>
            <div class="dialog-footer">
                <el-button v-if="!currentTaskId" type="primary" @click="dialogProgressVisible = false">确定</el-button>
            </div>
        </template>
    </el-dialog>

    <!-- 单选模板商品弹窗 -->
    <el-dialog v-model="itemSelectVisible" title="选择模板商品" width="950" append-to-body>
        <ItemSelect ref="itemSelectRef" @row-click="handleTemplateItemSelected" />
    </el-dialog>

    <CatPropShopDetail ref="shopRecordDetailRef" :recordId="recordId" @task-created="handleTaskCreated" />
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, useTemplateRef, watch } from 'vue'
import FormShop from '../components/FormShop.vue'
import CatPropShopDetail from './CatPropShopDetail.vue'
import ItemSelect from '@/components/ItemSelect.vue'
import { getItemWirelessUrl, getApproveStatus, isValidNumIid } from '@/utils/index'
import request from '@/utils/request'
import { useIndexMethod } from '@/composables/useIndexMethod'
import { useAutoRestoreForm } from '@/composables/useAutoRestoreForm'
import { Refresh, QuestionFilled } from '@element-plus/icons-vue'
import { parseCatPropSchema, countLength, getRule, isRuleDisabled } from './catPropSchema'
import { getCitiesByProvince, MUNICIPALITIES, normalizeProvinceName } from './chinaCities'

const props = defineProps({
    quotaStatus: { type: Object, required: true }
})
const emit = defineEmits(['refreshQuota'])

// ========== 模板商品 & 类目属性 ==========
const formShopRef = useTemplateRef('formShopRef')
const templateNumIid = ref('')
const templateTitle = ref('')
const itemSelectVisible = ref(false)
const itemSelectRef = useTemplateRef('itemSelectRef')
const loadedTemplateId = ref('')
const schemaLoading = ref(false)
const schemaLoaded = ref(false)
const categoryName = ref('')
const propsState = ref([])

const handleTemplateInput = () => {
    if (String(templateNumIid.value || '').trim() === loadedTemplateId.value) {
        return
    }
    templateTitle.value = ''
    resetProps()
}

const resetProps = () => {
    propsState.value = []
    schemaLoaded.value = false
    categoryName.value = ''
    loadedTemplateId.value = ''
    tableDataPreview.value = []
}

const handleTemplateItemSelected = (row) => {
    if (!row) {
        return
    }
    templateNumIid.value = String(row.num_iid)
    templateTitle.value = row.title || ''
    itemSelectVisible.value = false
    resetProps()
    // 从弹窗选中商品后自动获取属性，无需手动点击
    fetchProps()
}

const fetchProps = async () => {
    const numIid = String(templateNumIid.value || '').trim()
    const valid = isValidNumIid(numIid)
    if (valid !== true) {
        ElMessage.error(valid)
        return
    }
    schemaLoading.value = true
    try {
        const response = await request.get('/api/v1/batch-update-cat-prop/props', {
            params: { numIid }
        })
        if (response.data.code !== 0) {
            ElMessage.error(response.data.msg || '获取属性失败')
            return
        }
        const data = response.data.data || {}
        const schemaXml = data.schemaXml || data.schema || ''
        const { fields, parseError } = parseCatPropSchema(schemaXml)
        if (parseError) {
            ElMessage.error(parseError)
            return
        }
        // 模板省份为直辖市/其他时，schema 可能不包含城市字段；
        // 省份切换到非直辖市/其他时需要城市选项，这里在省份后补一个城市字段（值为城市名提交，id 为占位 id，后端按名称绑定目标商品的真实字段）
        const provinceIndex = fields.findIndex(f => f.name === '省份')
        if (provinceIndex >= 0 && !fields.some(f => f.name === '城市')) {
            fields.splice(provinceIndex + 1, 0, {
                id: fields[provinceIndex].id + '-13521914',
                name: '城市',
                type: 'singleCheck',
                required: false,
                readOnly: false,
                rules: [],
                options: [],
                unit: '',
                propertyTip: '',
                tip: '',
                value: null,
                defaultValue: null,
                checked: false
            })
        }
        propsState.value = fields
        // 城市属性的 schema 默认值是 vid（数字），但城市控件用城市名作 value，需映射为城市名
        const cityFieldInit = fields.find(f => f.name === '城市')
        if (cityFieldInit && cityFieldInit.value != null) {
            const vid = String(cityFieldInit.value)
            const opt = (cityFieldInit.options || []).find(o => String(o.value) === vid)
            cityFieldInit.value = opt ? opt.label : null
        }
        console.log('[cat-prop fetchProps] 共', fields.length, '个字段，名称：', fields.map(f => f.name).join(', '))
        console.log('[cat-prop fetchProps] 城市字段存在？', !!cityFieldInit, '默认值=', cityFieldInit?.value)
        schemaLoaded.value = true
        loadedTemplateId.value = numIid
        categoryName.value = data.categoryName || ''
        if (data.title) {
            templateTitle.value = data.title
        }
        tableDataPreview.value = []
        if (!fields.length) {
            ElMessage.warning('该商品暂无可修改的类目属性')
        }
    } catch (error) {
        // 错误已由 request.js 拦截器提示，避免重复弹
    } finally {
        schemaLoading.value = false
    }
}

// 各属性当前值（用于计算 depend-group 依赖）
const valueMap = computed(() => {
    const map = {}
    propsState.value.forEach(p => {
        map[p.id] = p.value
    })
    return map
})

const disabledMap = computed(() => {
    const map = {}
    propsState.value.forEach(p => {
        map[p.id] = isRuleDisabled(p, valueMap.value)
    })
    return map
})

const isAttrDisabled = (p) => {
    return p.readOnly || disabledMap.value[p.id] === true
}

const isSelectType = (p) => p.type === 'singleCheck' || p.type === 'multiCheck'

// 带单位的 input 属性提交时拼回单位（如 24 → 24g），与淘宝“值单位”格式一致
const getSubmitValue = (p) => {
    if (p.type === 'input' && p.unit && typeof p.value === 'string'
        && p.value !== '' && !p.value.endsWith(p.unit)) {
        return p.value + p.unit
    }
    return p.value
}

const getValueText = (p) => {
    if (p.type === 'singleCheck') {
        const option = p.options.find(opt => opt.value === p.value)
        return option ? option.label : (p.value ?? '')
    }
    if (p.type === 'multiCheck') {
        if (!Array.isArray(p.value)) {
            return p.value ?? ''
        }
        return p.value.map(value => {
            const option = p.options.find(opt => opt.value === value)
            return option ? option.label : value
        }).join('、')
    }
    return getSubmitValue(p) ?? ''
}

// ========== 支持自定义输入的单选属性（如品牌） ==========
// 候选数量上限：品牌等属性选项可能上万条，全量匹配后只渲染命中的前 N 条，避免下拉渲染卡顿
const MAX_SUGGESTIONS = 30

// 在全量选项中按名称匹配（数据源始终是完整选项，N 只限制展示条数）
const matchPropOptions = (p, query) => {
    const keyword = String(query ?? '').trim().toLowerCase()
    if (!keyword) {
        return p.options.slice(0, MAX_SUGGESTIONS)
    }
    const matched = []
    for (const option of p.options) {
        if (String(option.label).toLowerCase().includes(keyword)) {
            matched.push(option)
            if (matched.length >= MAX_SUGGESTIONS) {
                break
            }
        }
    }
    return matched
}

// 输入框展示文本：值命中选项时展示名称，自定义值直接展示输入内容
const getInputText = (p) => String(getValueText(p) ?? '')

// 当前值是否为选项之外的自定义值
const isCustomValue = (p) => !valueIsEmpty(p.value) && !p.options.some(o => o.value === p.value)

const fetchPropSuggestions = (p, query, cb) => {
    cb(matchPropOptions(p, query))
}

// 不支持自定义输入的属性：记录当前搜索词，由 getPropOptions 决定渲染哪些选项
const handlePropFilter = (p, query) => {
    p.optionKeyword = String(query ?? '')
}

// 渲染用的候选（最多 30 条，且始终包含当前选中项，保证选中项能回显名称）
const getPropOptions = (p) => {
    const list = matchPropOptions(p, p.optionKeyword)
    const selected = p.options.find(o => o.value === p.value)
    if (selected && !list.some(o => o.value === selected.value)) {
        list.push(selected)
    }
    return list
}

// 输入即生效：回车/失焦都会保留输入内容，无需再从下拉框点选
const handleCustomInput = (p, val) => {
    p.value = val == null ? '' : val
}

const handleCustomSelect = (p, item) => {
    p.value = item.value
}

// 失焦时若输入与某个选项名称完全一致，改用该选项的值（走标准属性值，如品牌 id）
const commitCustomInput = (p) => {
    const text = String(p.value ?? '').trim()
    if (!text) {
        return
    }
    const option = p.options.find(opt => opt.label === text)
    const next = option ? option.value : text
    if (next !== p.value) {
        p.value = next
    }
}

// ========== 产地/省份/城市父子属性联动 ==========
const originProp = computed(() => propsState.value.find(p => p.name === '产地'))
// 「中国大陆」选项的 vid（按 displayName 动态匹配，不同类目 vid 不同）
const chinaOriginVid = computed(() => {
    const opt = (originProp.value?.options || []).find(o => o.label === '中国大陆')
    return opt ? String(opt.value) : null
})
// 产地当前值（勾选修改时随用户选择变化，未勾选时保持模板默认值）
const originActiveValue = computed(() => {
    const v = originProp.value?.value
    return v == null ? null : String(v)
})
// 省份/城市显示规则：
//  - 省份：产地为中国大陆时显示（产地无中国大陆选项时默认显示）
//  - 城市：省份选中后显示，但直辖市和"其他"时隐藏
const provinceField = computed(() => propsState.value.find(p => p.name === '省份'))
const cityField = computed(() => propsState.value.find(p => p.name === '城市'))

// 城市是否应显示（单一数据源，内联所有逻辑避免 computed 链断依赖）
const cityShouldShow = computed(() => {
    const pf = provinceField.value
    if (!pf || pf.value == null) return false
    const opt = (pf.options || []).find(o => String(o.value) === String(pf.value))
    if (!opt) return false
    const name = normalizeProvinceName(opt.label)
    if (!name) return false
    if (MUNICIPALITIES.includes(name) || name === '其他') return false
    return true
})

// 省份规范化名称（给 cityOptions 和调试用）
const provinceDisplayName = computed(() => {
    const pf = provinceField.value
    if (!pf || pf.value == null) return null
    const opt = (pf.options || []).find(o => String(o.value) === String(pf.value))
    return opt ? normalizeProvinceName(opt.label) : null
})

// 调试 computed：值变化时输出
watch([provinceDisplayName, () => provinceField.value?.value, cityShouldShow], ([name, val, show]) => {
    console.log('[cat-prop] 省份名称=', name, '省份value=', val, '城市应显示=', show)
}, { immediate: true })

const isSubPropVisible = (p) => {
    if (p.name === '省份') {
        if (!chinaOriginVid.value) return true
        return originActiveValue.value === chinaOriginVid.value
    }
    if (p.name === '城市') {
        return cityShouldShow.value
    }
    return true
}
const visibleProps = computed(() => propsState.value.filter(p => isSubPropVisible(p)))

// 当前省份对应的城市选项（前端静态中国行政区划数据，按规范化后的省份名查找）
const cityOptions = computed(() => {
    const list = getCitiesByProvince(provinceDisplayName.value)
    return list.map(c => ({ value: c, label: c }))
})

// 产地不是中国大陆时隐藏省份/城市，并清空其勾选与值，避免残留提交
watch(originActiveValue, () => {
    if (chinaOriginVid.value && originActiveValue.value !== chinaOriginVid.value) {
        ;[provinceProp.value, cityProp.value].forEach(p => {
            if (p) {
                p.checked = false
                p.value = null
            }
        })
    }
})

// 省份变化时强制勾选城市并清空城市值，提示用户重选；省份为直辖市/其他时由下方 watcher 取消勾选
watch(() => provinceField.value?.value, (val, oldVal) => {
    if (oldVal !== undefined && val !== oldVal && cityField.value) {
        cityField.value.checked = true
        cityField.value.value = null
    }
})
watch(provinceDisplayName, (name) => {
    if (name && (MUNICIPALITIES.includes(name) || name === '其他') && cityField.value) {
        cityField.value.checked = false
        cityField.value.value = null
    }
})

const selectedProps = computed(() => {
    return propsState.value.filter(p => p.checked && isSubPropVisible(p)).map(p => ({
        id: p.id,
        name: p.name,
        type: p.type,
        value: getSubmitValue(p),
        valueText: getValueText(p)
    }))
})

const unitLabel = (unit) => {
    if (unit === 'character') {
        return '个字符'
    }
    if (unit === 'byte') {
        return '字节'
    }
    return ''
}

// 规则提示（长度、数值区间等）
const getRuleHint = (p) => {
    const hints = []
    const maxLengthRule = getRule(p.rules, 'maxLengthRule')
    if (maxLengthRule) {
        hints.push(`最多${maxLengthRule.value}${unitLabel(maxLengthRule.unit)}`)
    }
    const minLengthRule = getRule(p.rules, 'minLengthRule')
    if (minLengthRule) {
        hints.push(`至少${minLengthRule.value}${unitLabel(minLengthRule.unit)}`)
    }
    const maxValueRule = getRule(p.rules, 'maxValueRule')
    if (maxValueRule) {
        hints.push(`${maxValueRule.exProperty === 'not include' ? '小于' : '小于等于'}${maxValueRule.value}`)
    }
    const minValueRule = getRule(p.rules, 'minValueRule')
    if (minValueRule) {
        hints.push(`${minValueRule.exProperty === 'not include' ? '大于' : '大于等于'}${minValueRule.value}`)
    }
    if (p.tip) {
        hints.push(p.tip)
    }
    return hints.join('；')
}

const getMaxInputNum = (p) => {
    const maxInputNumRule = getRule(p.rules, 'maxInputNumRule')
    return maxInputNumRule ? Number(maxInputNumRule.value) || 0 : 0
}

const valueIsEmpty = (value) => {
    return Array.isArray(value) ? value.length === 0 : (value === '' || value === null || value === undefined)
}

// 单个属性校验，返回错误提示（空字符串表示通过）
const validateAttr = (p) => {
    const value = p.value
    if (valueIsEmpty(value)) {
        if (p.required) {
            return isSelectType(p) ? '不能为空，请选择' : '不能为空，请填写'
        }
        return ''
    }

    if (Array.isArray(value)) {
        const maxInputNumRule = getRule(p.rules, 'maxInputNumRule')
        if (maxInputNumRule && value.length > Number(maxInputNumRule.value)) {
            return `最多选择${maxInputNumRule.value}个`
        }
        const minInputNumRule = getRule(p.rules, 'minInputNumRule')
        if (minInputNumRule && value.length < Number(minInputNumRule.value)) {
            return `至少选择${minInputNumRule.value}个`
        }
        return ''
    }

    let text = String(value)
    // 带单位的属性用户可能直接输入了“值单位”格式（如 24g），校验前剥离单位，提交时由 getSubmitValue 统一拼接
    if (p.type === 'input' && p.unit && text.endsWith(p.unit)) {
        text = text.slice(0, -p.unit.length)
    }
    // 带单位的属性值格式为“数字+单位”（如净含量 24g），剥离单位后必须是数字；提示要求整数时必须为整数
    if (p.type === 'input' && p.unit && text.trim() !== '') {
        const requireInteger = String(p.propertyTip || p.tip || '').includes('整数')
        const pattern = requireInteger ? /^-?\d+$/ : /^-?\d+(\.\d+)?$/
        if (!pattern.test(text.trim())) {
            return requireInteger ? '请输入整数' : '请输入数字'
        }
    }
    const valueTypeRule = p.rules.find(rule => rule.name === 'valueTypeRule' && !rule.target)
    if (valueTypeRule) {
        if (valueTypeRule.value === 'decimal' && !/^-?\d+(\.\d+)?$/.test(text.trim())) {
            return '请输入数字'
        }
        if ((valueTypeRule.value === 'integer' || valueTypeRule.value === 'long') && !/^-?\d+$/.test(text.trim())) {
            return '请输入整数'
        }
        if (valueTypeRule.value === 'url' && !/^https?:\/\//.test(text.trim())) {
            return '请输入有效的链接'
        }
    }

    const maxLengthRule = getRule(p.rules, 'maxLengthRule')
    if (maxLengthRule && countLength(text, maxLengthRule.unit) > Number(maxLengthRule.value)) {
        return `长度不能超过${maxLengthRule.value}${unitLabel(maxLengthRule.unit)}`
    }
    const minLengthRule = getRule(p.rules, 'minLengthRule')
    if (minLengthRule && countLength(text, minLengthRule.unit) < Number(minLengthRule.value)) {
        return `长度不能少于${minLengthRule.value}${unitLabel(minLengthRule.unit)}`
    }

    const number = Number(text)
    if (!Number.isNaN(number) && text.trim() !== '') {
        const maxValueRule = getRule(p.rules, 'maxValueRule')
        if (maxValueRule) {
            const maxValue = Number(maxValueRule.value)
            if (!Number.isNaN(maxValue) && (maxValueRule.exProperty === 'not include' ? number >= maxValue : number > maxValue)) {
                return `不能大于${maxValueRule.value}`
            }
        }
        const minValueRule = getRule(p.rules, 'minValueRule')
        if (minValueRule) {
            const minValue = Number(minValueRule.value)
            if (!Number.isNaN(minValue) && (minValueRule.exProperty === 'not include' ? number <= minValue : number < minValue)) {
                return `不能小于${minValueRule.value}`
            }
        }
    }

    const regxRule = getRule(p.rules, 'regxRule')
    if (regxRule && regxRule.value) {
        try {
            if (!new RegExp(regxRule.value).test(text)) {
                return '格式不正确'
            }
        } catch (error) {
            // 淘宝侧正则前端无法识别时忽略
        }
    }

    return ''
}

const validateProps = () => {
    const checkedProps = propsState.value.filter(p => p.checked && isSubPropVisible(p))
    if (!checkedProps.length) {
        ElMessage.error('请至少勾选一个要修改的属性')
        return false
    }
    for (const p of checkedProps) {
        if (p.readOnly || isAttrDisabled(p)) {
            ElMessage.error(`属性「${p.name}」当前不可修改，请取消勾选`)
            return false
        }
        const message = validateAttr(p)
        if (message) {
            ElMessage.error(`属性「${p.name}」${message}`)
            return false
        }
    }
    return true
}

// ========== 执行方式 ==========
const executeForm = reactive({
    executeMode: 'immediate',
    taskTime: '',
    repeat: 0
})

// 修改后自动恢复原属性
const {
    restoreForm, delayMax, restoreDelayText, checkRestoreSetting, buildRestoreFields,
    startCountdownTimer, stopCountdownTimer, restoreRemainingText
} = useAutoRestoreForm(executeForm)

// ========== 预览 ==========
const loadingPreview = ref(false)
const tableDataPreview = ref([])

const buildContentPayload = () => {
    return {
        templateNumIid: String(templateNumIid.value || '').trim(),
        props: selectedProps.value
    }
}

const preview = async () => {
    if (!validateProps()) {
        return
    }
    loadingPreview.value = true
    try {
        const response = await request.post('/api/v1/batch-update-cat-prop/preview', {
            filterForm: formShopRef.value.form,
            ...buildContentPayload()
        })
        loadingPreview.value = false
        if (response.data.code === 0) {
            tableDataPreview.value = response.data.data.rows || []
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

watch(propsState, () => {
    tableDataPreview.value = []
}, { deep: true })

const formShopChange = () => {
    tableDataPreview.value = []
}

// ========== 开始修改 ==========
const dialogProgressVisible = ref(false)
const percentage = ref(0)
const saveCompleteMsg = ref('')
const progressStats = reactive({ total: 0, success: 0, fail: 0, skip: 0, unit: 'item' })

// 进度口径：row=明细行（条），item=商品（个商品）；每次以接口响应为准，不缓存上一次的值
const progressUnit = computed(() => {
    const isRow = progressStats.unit === 'row'
    return { isRow, totalLabel: isRow ? '总明细' : '总商品', suffix: isRow ? ' 条' : '' }
})
const currentTaskId = ref(null)
const currentPhase = ref('')
// 进度弹窗跟踪的任务类型：modify=本次开始修改，restore=明细里手动恢复
const currentTaskKind = ref('')
const pollTimer = ref(null)

// 可修改商品数（hasChange 的行），按钮置灰与提交校验共用
const updatableCount = computed(() => tableDataPreview.value.filter(row => row.hasChange).length)

const startUpdate = () => {
    if (!validateProps()) {
        return
    }
    // 定时任务允许预览无变化时提交：任务到点执行时会按当时属性重新计算
    if (updatableCount.value === 0 && executeForm.executeMode !== 'scheduled') {
        ElMessage.error('没有可修改商品')
        return
    }
    if (!checkRestoreSetting()) {
        return
    }

    if (executeForm.executeMode === 'scheduled') {
        if (!executeForm.taskTime) {
            ElMessage.error('请选择任务执行时间')
            return
        }
        const taskTime = new Date(executeForm.taskTime)
        if (taskTime <= new Date()) {
            ElMessage.error('任务执行时间必须晚于当前时间')
            return
        }
        const repeatText = { 0: '不重复', 1: '每天', 2: '每周', 3: '工作日', 4: '周末' }[executeForm.repeat]
        let msg = `即将创建定时任务：<br />`
        msg += `执行时间：<span class="h-b">${executeForm.taskTime}</span><br />`
        msg += `重复周期：<span class="h-b">${repeatText}</span><br />`
        msg += `修改商品数：<span class="h-b">${updatableCount.value}</span> 个<br />`
        if (restoreForm.enabled) {
            msg += `自动恢复：修改完成后 <span class="h-b">${restoreDelayText()}</span> 自动改回原属性<br />`
        }
        if (updatableCount.value === 0) {
            msg += '当前筛选结果暂无变化，任务到点执行时会按当时属性重新计算<br />'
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

    let msg = '即将修改<span class="h-b">' + updatableCount.value + '</span>个商品的类目属性'
    if (props.quotaStatus.dailyLimit > 0) {
        msg += '，批量改类目属性今日限额<span class="h-b">' + props.quotaStatus.dailyLimit + '</span>个'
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
    if (restoreForm.enabled) {
        msg += '<br />修改完成后 <span class="h-b">' + restoreDelayText() + '</span> 自动改回原属性'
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
            const response = await request.get('/api/v1/batch-update-cat-prop/task-progress', {
                params: { task_id: taskId }
            })
            const data = response.data.data
            currentPhase.value = data.phase || ''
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
                // 立即修改完成后会进入「等待到点恢复」阶段，恢复在后台到点执行，不再占用进度弹窗
                if (currentTaskKind.value === 'modify' && data.phase === 'restore') {
                    stopPolling()
                    currentTaskId.value = null
                    currentPhase.value = ''
                    dialogProgressVisible.value = false
                    ElMessage.success(data.message ? '属性修改完成，' + data.message : '属性修改完成')
                    getShopRecord()
                    emit('refreshQuota')
                    return
                }
                percentage.value = isRow ? rowPercentage : data.progress
                // 恢复阶段（含等待到点恢复）展示后端下发的恢复提示
                if (data.phase === 'restore') {
                    saveCompleteMsg.value = data.message || ''
                }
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
    dialogProgressVisible.value = true
    percentage.value = 0
    saveCompleteMsg.value = ''
    currentPhase.value = ''
    progressStats.total = 0
    progressStats.success = 0
    progressStats.fail = 0
    progressStats.skip = 0
    progressStats.unit = 'item'
    try {
        const response = await request.post('/api/v1/batch-update-cat-prop/create-task', {
            filterForm: formShopRef.value.form,
            ...buildContentPayload(),
            ...buildRestoreFields()
        })
        if (response.data.code === 0) {
            currentTaskId.value = response.data.data.taskId
            currentTaskKind.value = 'modify'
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
    dialogProgressVisible.value = true
    percentage.value = 0
    saveCompleteMsg.value = ''
    currentPhase.value = ''
    progressStats.total = 0
    progressStats.success = 0
    progressStats.fail = 0
    progressStats.skip = 0
    progressStats.unit = 'item'
    currentTaskId.value = taskId
    currentTaskKind.value = 'restore'
    getShopRecord()
    startPolling(taskId)
}

const doCreateScheduledTask = async () => {
    try {
        const response = await request.post('/api/v1/batch-update-cat-prop/create-scheduled-task', {
            filterForm: formShopRef.value.form,
            ...buildContentPayload(),
            taskTime: executeForm.taskTime,
            repeat: executeForm.repeat,
            ...buildRestoreFields()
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

// ========== 修改记录 ==========
const tableDataRecord = ref([])
const currentPageRecord = ref(1)
const pageSizeRecord = ref(10)
const totalRecord = ref(0)
const getShopRecord = (showSuccess = false) => {
    request.post('/api/v1/batch-update-cat-prop/get-shop-record', {
        page: currentPageRecord.value,
        pageSize: pageSizeRecord.value
    }).then(response => {
        tableDataRecord.value = response.data.data.rows || []
        totalRecord.value = response.data.data.total || 0
        // 存在待恢复的任务时，按秒刷新倒计时
        if (tableDataRecord.value.some(row => row.phase === 'restore')) {
            startCountdownTimer()
        } else {
            stopCountdownTimer()
        }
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

// 取消任务（取消只停任务、不动属性；等待恢复阶段取消则属性保持改后状态）
const cancelTask = (row) => {
    const tip = row.phase === 'restore'
        ? '取消后不再执行（含自动恢复），属性保持当前状态，是否继续？<br />取消后如需改回原属性，可在该任务的修改记录中手动恢复。'
        : '确定取消该任务吗？取消后任务不再执行，属性不会改动。'
    ElMessageBox.confirm(tip, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '再想想',
        type: 'warning',
        dangerouslyUseHTMLString: true
    }).then(() => {
        doCancelTask(row)
    }).catch(() => { })
}

const doCancelTask = (row) => {
    const taskId = row.id
    request.post('/api/v1/batch-update-cat-prop/cancel-task', {
        taskId: taskId
    }).then(response => {
        if (response.data.code === 0) {
            if (row.phase === 'restore') {
                ElMessage.warning('任务已取消，属性未恢复，可在修改记录中恢复')
            } else {
                ElMessage.success('任务已取消')
            }
            // 取消的正是当前进度弹窗里跟踪的任务，停止轮询并提示
            if (currentTaskId.value == taskId) {
                stopPolling()
                currentTaskId.value = null
                currentPhase.value = ''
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
    if (recordTimer) {
        return
    }
    recordTimer = setInterval(() => {
        if (!document.hidden) {
            getShopRecord()
        }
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
    stopCountdownTimer()
})

defineExpose({ getShopRecord })
</script>

<style scoped>
.cat-prop-tip {
    margin-bottom: 15px;
}

.template-form {
    margin-bottom: 0;
}

.template-title {
    margin: -5px 0 15px 0;
    color: #909399;
    font-size: 12px;
}

.cat-prop-panel {
    margin-bottom: 15px;
}

.cat-prop-summary {
    margin-bottom: 10px;
    color: #606266;
    font-size: 13px;
}

.cat-prop-grid {
    display: grid;
    grid-template-columns: max-content max-content;
    column-gap: 60px;
    row-gap: 18px;
}

.cat-prop-item {
    display: flex;
    flex-direction: column;
}

.cat-prop-head {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-bottom: 6px;
    font-size: 13px;
    color: #303133;
}

.required-star {
    color: #f56c6c;
    margin-right: 2px;
}

.tip-icon {
    color: #909399;
    cursor: help;
}

.readonly-tag {
    color: #909399;
    font-size: 12px;
}

.cat-prop-control {
    padding-left: 24px;
    min-width: 350px;
    max-width: 500px;
}

.input-with-unit {
    display: flex;
    align-items: center;
    gap: 6px;
}

.unit-text {
    color: #909399;
    font-size: 13px;
    white-space: nowrap;
}

.prop-tip {
    margin-top: 4px;
    color: #909399;
    font-size: 12px;
    line-height: 1.5;
}

.change-line {
    line-height: 1.8;
}

.change-name {
    color: #606266;
}

.change-arrow {
    margin: 0 5px;
    color: #909399;
}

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

.form-group-title {
    color: #303133;
    margin-bottom: 10px;
    font-size: 14px;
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

.gray-tip {
    color: #909399;
    font-size: 12px;
}

.ml-5 {
    margin-left: 5px;
}

.mt-15 {
    margin-top: 15px;
}

.h-b {
    font-weight: bold;
    color: #409EFF;
}

.h {
    font-weight: 500;
}

.red {
    color: #F56C6C;
}

.text-gray {
    color: #909399;
}
</style>
