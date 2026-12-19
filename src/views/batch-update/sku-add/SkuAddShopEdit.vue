<template>
    <el-divider content-position="left">修改范围</el-divider>
    <FormShop ref="formShopRef" @form-change="formShopChange" />

    <el-divider content-position="left">修改内容</el-divider>
    <el-form :inline="true" :model="updateContentForm" label-width="auto" style="width:100%">
        <!-- ========== 销售属性（按商品结构分组） ========== -->
        <div class="form-group">
            <div class="form-group-title">销售属性</div>
            <div class="sku-filter-row">
                <span class="sku-filter-label">选择销售属性</span>
                <el-select v-model="activeSignature" style="width:360px" :loading="loadingProps"
                    placeholder="请先读取商品销售属性" @change="handleGroupChange">
                    <el-option v-for="group in propGroups" :key="group.signature" :value="group.signature"
                        :label="groupLabel(group)" />
                </el-select>
                <el-button size="small" plain type="primary" @click="loadSkuProps" :loading="loadingProps">
                    {{ loadingProps ? '读取中' : '读取当前筛选条件下商品销售属性' }}
                </el-button>
                <span v-if="propTotal" class="gray-tip ml-10">
                    共 {{ propTotal }} 个商品，检测到 {{ propGroups.length }} 种「销售属性组合」
                </span>
            </div>
            <div v-if="activeGroup" class="rule-tip">
                当前「销售属性组合」共 {{ activeGroup.count }} 个商品<template v-if="skippedGroupCount > 0">，其余
                    {{ skippedGroupCount }} 个商品销售属性结构不同，将在预览中跳过（一次只能修改一种销售属性组合）（可切换组合或改用列表修改）</template>
            </div>
            <div v-if="activeGroup && activeGroup.empty" class="rule-tip warn">
                该「销售属性组合」下商品可选的销售属性值没有交集，请改用列表修改逐商品新增
            </div>
            <div v-for="prop in activeProps" :key="prop.name" class="prop-block">
                <div class="prop-block-title">
                    {{ prop.name }}
                    <span class="gray-tip">（已选 {{ selectedCount(prop.name) }}）</span>
                    <span v-if="prop.allowCustom" class="gray-tip prop-custom-tip">支持自定义输入</span>
                </div>
                <div class="prop-block-body">
                    <div v-for="(value, index) in (selections[prop.name] || [])" :key="index" class="prop-value-row">
                        <!-- 属性图：接口 rules 返回 valueAttributeRule=img 时才展示，从图片空间选择 -->
                        <div v-if="prop.supportsImage" class="prop-img-picker"
                            @click="openPictureSpace({ type: 'prop', value })">
                            <img v-if="value.img" :src="getPictureThumbUrl(value.img, '40x40')" class="prop-img" />
                            <div v-else class="prop-img-empty">
                                <el-icon>
                                    <Picture />
                                </el-icon>
                            </div>
                        </div>
                        <!-- 属性值：颜色按色系选择且可自定义，尺码点击输入框弹窗选择，其他属性可搜索/自定义 -->
                        <ColorValuePicker v-if="prop.isColor" v-model="value.name"
                            :groups="colorPickerGroups(prop, index)" :allow-custom="prop.allowCustom"
                            :placeholder="'请选择' + prop.name" @update:model-value="() => onValueChange(prop, value)" />
                        <SizeGroupPicker v-else-if="prop.type === 'sizeGroup'" :groups="prop.groups"
                            :current-values="value.name ? [value] : []"
                            :selected-values="selections[prop.name] || []" :prop-name="prop.name"
                            :total-count="activeGroup?.count || 0" :custom-max-length="prop.customMaxLength"
                            @confirm="(payload) => applySizeSelection(prop, index, payload)">
                            <el-input :model-value="value.name" readonly class="prop-size-input"
                                :placeholder="'请选择' + prop.name" />
                        </SizeGroupPicker>
                        <el-select v-else v-model="value.name" filterable clearable :allow-create="prop.allowCustom"
                            default-first-option placeholder="请选择" class="prop-value-select"
                            @change="() => onValueChange(prop, value)">
                            <el-option v-for="opt in rowOptions(prop, index)" :key="opt.name" :value="opt.name"
                                :label="optionLabel(prop, opt)" />
                        </el-select>
                        <!-- 属性备注：接口 rules 返回 valueAttributeRule=remark 时才展示 -->
                        <el-input v-if="prop.supportsRemark" v-model="value.remark" class="prop-remark-input"
                            :maxlength="prop.remarkMaxLength" clearable placeholder="备注(可选)" />
                        <el-icon class="prop-value-del" @click="removePropRow(prop.name, index)">
                            <Delete />
                        </el-icon>
                    </div>
                    <el-button class="prop-add-btn" :icon="Plus" @click="addPropRow(prop)" />
                </div>
            </div>
        </div>

        <!-- ========== 销售规格（属性逐列 + 每行独立参数，参数列由 schema 字段驱动） ========== -->
        <div class="form-group">
            <div class="form-group-title">
                销售规格
                <span class="gray-tip ml-10">共 {{ specRows.length }} 个SKU，每行参数可单独填写</span>
            </div>
            <div v-if="batchFields.length" class="sku-filter-row">
                <template v-for="field in batchFields" :key="field.id">
                    <span class="sku-filter-label">{{ field.name }}</span>
                    <el-input-number v-model="batchValues[field.id]" :min="numberBounds(field).min"
                        :max="numberBounds(field).max" :precision="numberBounds(field).precision"
                        controls-position="right" size="small" style="width:130px" />
                </template>
                <el-button size="small" plain :disabled="!specRows.length" @click="fillAllRows">批量填写</el-button>
                <span class="gray-tip ml-10">批量填写会把值填入全部SKU行</span>
            </div>
            <div v-if="inconsistentDepends.length" class="rule-tip warn">
                <div v-for="dep in inconsistentDepends" :key="dep.id">
                    「{{ dep.name }}」取值不一致（{{ dependDistributionText(dep) }}），依赖它的字段只对取值匹配的商品生效
                </div>
            </div>
            <div v-if="hiddenFieldNames.length" class="rule-tip">
                当前商品的「{{ hiddenFieldNames.join('」「') }}」按商品统一设置，无需按SKU填写，已隐藏
            </div>
            <div class="sku-filter-row">
                <span class="sku-filter-label">跳过已存在</span>
                <el-switch v-model="updateContentForm.skipExists" size="small" />
                <span class="gray-tip ml-10">跳过已存在相同销售规格的商品</span>
            </div>
            <el-table :data="specRows" size="small" border max-height="320">
                <el-table-column type="index" label="序号" width="55" />
                <el-table-column v-for="prop in activeProps" :key="prop.name" :label="prop.name" min-width="130">
                    <template #default="scope">
                        <div class="spec-prop-cell">
                            <el-image v-if="scope.row.cells[prop.name]?.img"
                                :src="getPictureThumbUrl(scope.row.cells[prop.name].img, '40x40')"
                                class="spec-prop-img" />
                            <span>{{ specPropText(scope.row, prop.name) }}</span>
                        </div>
                    </template>
                </el-table-column>
                <el-table-column v-for="field in visibleFields" :key="field.id" :min-width="field.minWidth">
                    <template #header>
                        <span class="field-header">
                            <span>{{ field.name }}</span>
                            <span v-if="field.required" class="field-required">*</span>
                            <el-popover v-if="field.tips.length" placement="top" trigger="hover" :width="360">
                                <template #reference>
                                    <el-icon class="field-tip-icon">
                                        <InfoFilled />
                                    </el-icon>
                                </template>
                                <div class="field-tips" v-html="field.tips.join('')"></div>
                            </el-popover>
                        </span>
                    </template>
                    <template #default="scope">
                        <el-input-number v-if="field.control === 'number'" v-model="scope.row.fields[field.id]"
                            :min="numberBounds(field).min" :max="numberBounds(field).max"
                            :precision="numberBounds(field).precision" :disabled="!field.editable"
                            controls-position="right" size="small" style="width:100%" />
                        <el-select v-else-if="field.control === 'select' || field.control === 'radio'"
                            v-model="scope.row.fields[field.id]" size="small" :clearable="!field.required"
                            :disabled="!field.editable" :placeholder="field.placeholder || '请选择'"
                            style="width:100%">
                            <el-option v-for="opt in field.options" :key="opt.value" :value="opt.value"
                                :label="opt.label" :disabled="opt.disabled" />
                        </el-select>
                        <div v-else-if="field.control === 'image'" class="prop-img-picker"
                            :class="{ 'is-disabled': !field.editable }"
                            @click="openPictureSpace({ type: 'field', row: scope.row, field })">
                            <img v-if="scope.row.fields[field.id]"
                                :src="getPictureThumbUrl(scope.row.fields[field.id], '40x40')" class="prop-img" />
                            <div v-else class="prop-img-empty">
                                <el-icon>
                                    <Picture />
                                </el-icon>
                            </div>
                        </div>
                        <el-input v-else v-model="scope.row.fields[field.id]" size="small" :clearable="!field.required"
                            :maxlength="field.rules.maxChars || undefined" :disabled="!field.editable"
                            :placeholder="field.placeholder || (field.required ? '必填' : '选填')" />
                    </template>
                </el-table-column>
            </el-table>
        </div>

        <!-- ========== 执行方式 ========== -->
        <div class="form-group">
            <div class="form-group-title">执行方式</div>
            <div class="sku-filter-row">
                <el-radio-group v-model="executeForm.executeMode">
                    <el-radio value="immediate">立即增加</el-radio>
                    <el-radio value="scheduled">定时增加</el-radio>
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
            {{ executeForm.executeMode === 'scheduled' ? '创建定时任务' : '开始增加' }}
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
                            状态:{{ getApproveStatus(scope.row.approveStatus) }}</el-row>
                    </div>
                </div>
            </template>
        </el-table-column>
        <el-table-column label="已有SKU" width="90">
            <template #default="scope">
                <span>{{ existingSkuCount(scope.row) }}</span>
            </template>
        </el-table-column>
        <el-table-column label="新增销售规格" min-width="200">
            <template #default="scope">
                <div v-if="scope.row.newSkus && scope.row.newSkus.length">
                    <div v-for="(sku, idx) in scope.row.newSkus" :key="idx" class="sku-line">
                        <el-tooltip v-for="img in valueImageList(sku)" :key="img.name" :content="img.name + '属性图'"
                            placement="top" :show-after="200">
                            <el-image :src="getPictureThumbUrl(img.url, '60x60')" fit="cover" class="sku-thumb"
                                :preview-src-list="[img.url]" preview-teleported lazy />
                        </el-tooltip>
                        <span class="sku-new" :title="sku.propertiesName">{{ sku.propertiesName || 'SKU' }}</span>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="新增SKU参数" min-width="230">
            <template #default="scope">
                <div v-if="scope.row.newSkus && scope.row.newSkus.length">
                    <div v-for="(sku, idx) in scope.row.newSkus" :key="idx" class="sku-line">
                        <el-tooltip v-if="sku.skuPicture" content="SKU图片" placement="top" :show-after="200">
                            <el-image :src="getPictureThumbUrl(sku.skuPicture, '60x60')" fit="cover" class="sku-thumb"
                                :preview-src-list="[sku.skuPicture]" preview-teleported lazy />
                        </el-tooltip>
                        <span>
                            价格:{{ Number(sku.price || 0).toFixed(2) }} 库存:{{ sku.stock ?? 0 }}
                            <template v-if="sku.outerId"> 编码:{{ sku.outerId }}</template>
                            <template v-if="sku.barcode"> 条码:{{ sku.barcode }}</template>
                            <template v-if="sku.quality || sku.skuQuality"> 分类:{{ skuQualityLabel(sku.quality || sku.skuQuality) }}</template>
                            <template v-if="sku.skuTitle"> 搜索标题:{{ sku.skuTitle }}</template>
                        </span>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="修改状态" min-width="170">
            <template #default="scope">
                <el-tag v-if="scope.row.hasChange" type="success" size="small">待增加</el-tag>
                <el-tag v-else type="info" size="small">无变化</el-tag>
                <div v-if="!scope.row.hasChange" class="gray-tip">{{ scope.row.skipMsg || '无需新增SKU' }}</div>
                <el-button v-if="!scope.row.hasChange && canSwitchGroup(scope.row)" link type="primary" size="small"
                    @click="switchGroup(scope.row.signature)">切换到此组合</el-button>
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
    <el-table size="small" :data="tableDataRecord" width="100%">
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
        <el-table-column property="updateRangeText" label="修改范围" width="150">
            <template #default="scope">
                <div v-html="scope.row.updateRangeText"></div>
            </template>
        </el-table-column>
        <el-table-column property="updateContentText" label="修改内容">
            <template #default="scope">
                <div class="record-content">
                    <template v-for="(seg, idx) in scope.row.contentSegments" :key="idx">
                        <span v-if="seg.type === 'text'" class="record-text" v-html="seg.text"></span>
                        <span v-else class="record-image-item">
                            <el-image :src="getPictureThumbUrl(seg.url, '60x60')" fit="cover" class="record-pic"
                                :preview-src-list="scope.row.contentImageUrls" :initial-index="seg.index"
                                preview-teleported lazy />
                            <el-tooltip content="复制链接" placement="top" :show-after="200">
                                <el-icon class="copy-icon" @click="copyText(seg.url)">
                                    <Link />
                                </el-icon>
                            </el-tooltip>
                        </span>
                    </template>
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
    <el-dialog v-model="dialogProgressVisible" title="增加进度" width="800" :close-on-click-modal="false"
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
                <el-button v-if="!currentTaskId" type="primary" @click="dialogProgressVisible = false">确定</el-button>
            </div>
        </template>
    </el-dialog>
    <SkuAddShopDetail ref="shopRecordDetailRef" :recordId="recordId" @task-created="handleTaskCreated" />
    <PictureSpace ref="pictureSpaceRef" @get-selection-picture="handlePictureSelected" />
</template>

<script setup>
import { onMounted, onUnmounted, ref, useTemplateRef, reactive, computed, watch } from 'vue'
import FormShop from '../components/FormShop.vue'
import SkuAddShopDetail from './SkuAddShopDetail.vue'
import ColorValuePicker from './ColorValuePicker.vue'
import SizeGroupPicker from './SizeGroupPicker.vue'
import PictureSpace from '@/components/PictureSpace.vue'
import { getItemWirelessUrl, getApproveStatus, getPictureThumbUrl, copyText } from '@/utils/index'
import request from '@/utils/request'
import { useIndexMethod } from '@/composables/useIndexMethod'
import { Refresh, Delete, Plus, Picture, InfoFilled, Link } from '@element-plus/icons-vue'
import {
    buildCombos, isColorProp, groupColorOptions,
    DEFAULT_SKU_FIELDS, FIELD_LEGACY_KEYS, normalizeSkuFields, normalizeDependFields,
    resolveSkuField, validateSkuFields, isBatchFillable, dependDistributionText,
    SKU_QUALITY_OPTIONS
} from './skuAddSchema'

const props = defineProps({
    quotaStatus: { type: Object, required: true }
})
const emit = defineEmits(['refreshQuota'])

// 修改内容：销售规格组合由接口返回的销售属性动态渲染，提交时只传属性名+值名（不传 pid/vid）
// batchValues 仅作为「批量填写」的默认值，字段来自 schema 里支持批量填写的项，实际提交以销售规格每行的值为准
const batchValues = reactive({})
const updateContentForm = reactive({
    skipExists: true
})

const executeForm = reactive({
    executeMode: 'immediate',
    taskTime: '',
    repeat: 0
})

// ========== 按商品读取销售属性并分组 ==========
const formShopRef = useTemplateRef('formShopRef')
const propGroups = ref([])
const propTotal = ref(0)
const loadingProps = ref(false)
const activeSignature = ref('')
const selections = reactive({})

const activeGroup = computed(() => propGroups.value.find(group => group.signature === activeSignature.value))
// 当前分组的销售属性结构：名称/是否可自定义/是否支持备注与属性图/尺码分组
const activeProps = computed(() => activeGroup.value?.props || [])
const activePropNames = computed(() => activeProps.value.map(prop => prop.name))
const skippedGroupCount = computed(() => Math.max(propTotal.value - (activeGroup.value?.count || 0), 0))

// ========== 销售规格字段：列/控件/选项/校验规则全部来自接口返回的 skuFields ==========
// 接口未返回 skuFields 时用默认字段兜底，页面表现与改造前写死的列一致
const baseFields = computed(() => (activeGroup.value?.skuFields?.length
    ? activeGroup.value.skuFields
    : DEFAULT_SKU_FIELDS))
// 依赖字段（如 deliveryTimeSetBySku）的聚合取值，用于求 depend 表达式
const dependContext = computed(() => {
    const context = {}
    ;(activeGroup.value?.dependFields || []).forEach(dep => {
        context[dep.id] = dep.value
    })
    return context
})
// 求值后的字段：visible/required 已按依赖字段算好，模板直接用
const activeFields = computed(() => baseFields.value.map(field => resolveSkuField(field, dependContext.value)))
const visibleFields = computed(() => activeFields.value.filter(field => field.visible !== false))
const batchFields = computed(() => visibleFields.value.filter(isBatchFillable))
const hiddenFieldNames = computed(() => activeFields.value
    .filter(field => field.visible === false)
    .map(field => field.name))
// 依赖字段在本次范围商品里取值不一致时，依赖它的字段只对取值匹配的商品生效
const inconsistentDepends = computed(() => (activeGroup.value?.dependFields || [])
    .filter(dep => dep.consistent === false))

// 数值字段边界：schema 的开区间按精度换算成可输入的最值（0 开区间 + 两位小数 → 0.01）
const numberBounds = (field) => {
    const rules = field.rules || {}
    const precision = rules.precision === null || rules.precision === undefined ? 0 : rules.precision
    const step = precision > 0 ? Number((1 / Math.pow(10, precision)).toFixed(precision)) : 1
    return {
        min: rules.min === null || rules.min === undefined
            ? undefined
            : (rules.minExclusive ? Number((rules.min + step).toFixed(precision)) : rules.min),
        max: rules.max === null || rules.max === undefined
            ? undefined
            : (rules.maxExclusive ? Number((rules.max - step).toFixed(precision)) : rules.max),
        precision
    }
}

// 批量填写工具条按当前分组的字段初始化取值，切换分组后保留已填的值
const syncBatchValues = () => {
    batchFields.value.forEach(field => {
        if (batchValues[field.id] === undefined) {
            batchValues[field.id] = null
        }
    })
}

// 已选销售属性值的全部组合，即生成的销售规格行
const comboRows = computed(() => buildCombos(selections))
// 规格行标识：优先按已选值的稳定 uid 匹配，修改属性值名称时仍能复用旧行已填数据
const specRowKey = (combo) => combo
    .map(item => item.propName + ':' + (item.uid || item.propValue))
    .sort()
    .join(';')
// 销售规格表格行：每个组合一行，行内参数按 schema 字段id存值，每行独立可改
const specRows = ref([])
const syncSpecRows = () => {
    const previous = new Map(specRows.value.map(row => [row.key, row]))
    // 新行的字段默认值：支持批量填写的字段取工具条上的值，其他字段取 schema 的默认值
    const defaults = {}
    activeFields.value.forEach(field => {
        defaults[field.id] = isBatchFillable(field)
            ? (batchValues[field.id] ?? null)
            : (field.defaultValue ?? null)
    })
    specRows.value = comboRows.value.map(combo => {
        const key = specRowKey(combo)
        const valueMap = {}
        const cells = {}
        combo.forEach(item => {
            valueMap[item.propName] = item.propValue
            cells[item.propName] = { img: item.img, remark: item.remark }
        })
        const old = previous.get(key)
        return {
            key,
            values: combo,
            valueMap,
            cells,
            fields: { ...defaults, ...(old ? old.fields : {}) }
        }
    })
}
watch(comboRows, syncSpecRows, { immediate: true })

// 批量填写：把工具条上的字段值填入全部SKU行
const fillAllRows = () => {
    const fills = batchFields.value.filter(field => batchValues[field.id] !== null
        && batchValues[field.id] !== undefined && batchValues[field.id] !== '')
    if (!fills.length) {
        ElMessage.warning('请先填写要批量填入的' + batchFields.value.map(field => field.name).join('/'))
        return
    }
    specRows.value.forEach(row => {
        fills.forEach(field => {
            row.fields[field.id] = batchValues[field.id]
        })
    })
}

// 属性值选项：尺码取各分组内所有尺码的合集，其他属性直接取 options
const propOptions = (prop) => prop.type === 'sizeGroup'
    ? (prop.groups || []).flatMap(group => group.options || [])
    : (prop.options || [])
// 已选销售属性值数量（忽略新增后未填值的空行）
const selectedCount = (propName) => (selections[propName] || []).filter(item => item.name).length
// 每行可选值：排除其他行已选的值，避免同一属性重复
const rowOptions = (prop, index) => {
    const values = selections[prop.name] || []
    const current = values[index]?.name
    return propOptions(prop).filter(opt => opt.name === current || !values.some(item => item.name === opt.name))
}
// 颜色弹窗的分组数据：色系 + 每个色值自己的色卡颜色 + 带「缺值提示」的选项文案
const colorPickerGroups = (prop, index) => groupColorOptions(rowOptions(prop, index)).map(group => ({
    ...group,
    options: group.options.map(opt => ({
        name: opt.name,
        text: optionLabel(prop, opt),
        color: opt.color || group.color
    }))
}))
// 标准值命中则记录 vid，未命中且允许自定义时按自定义值提交（自定义值 vid 由后端生成负数）
const onValueChange = (prop, value) => {
    const matched = propOptions(prop).find(opt => opt.name === value.name)
    if (matched) {
        value.custom = false
        value.vid = matched.vid || ''
        value.groupKey = ''
        value.groupName = ''
        if (matched.img && !value.img) {
            value.img = matched.img
        }
        return
    }
    value.custom = !!value.name
    value.vid = ''
    value.groupKey = ''
    value.groupName = ''
}
// 已选属性值的稳定标识：修改属性值名称时保持不变，保证对应规格行已填数据不丢失
let valueUidSeed = 0
const nextValueUid = () => 'v' + (++valueUidSeed)
const newValue = (extra = {}) => ({
    uid: nextValueUid(), name: '', vid: '', custom: false, img: '', remark: '', groupKey: '', groupName: '', ...extra
})
const addPropRow = (prop) => {
    if (!selections[prop.name]) {
        selections[prop.name] = []
    }
    if (selections[prop.name].some(item => !item.name)) {
        return
    }
    selections[prop.name].push(newValue())
}
// 尺码按分组弹窗选择：新增行可多选批量新增，已有行单选替换；切换分组确认后清空原分组尺码与SKU数据
const applySizeSelection = (prop, index, payload) => {
    const items = payload.values || []
    if (!items.length) {
        return
    }
    if (!selections[prop.name]) {
        selections[prop.name] = []
    }
    if (payload.groupChanged) {
        // 切换分组：原分组尺码及对应SKU数据清空，仅保留本次所选尺码（新 uid 使规格行按默认值重建）
        selections[prop.name] = items.map(item => newValue({
            name: item.name,
            vid: item.vid || '',
            custom: !!item.custom,
            groupKey: payload.groupKey,
            groupName: payload.groupName
        }))
        return
    }
    const current = selections[prop.name]
    const currentRow = current[index]
    // 当前行原尺码仍被选中时复用原值对象（保留备注/属性图/uid）；
    // 被替换成其他尺码时把原 uid 转给新尺码，保证该行已填的规格参数继续保留
    const matchedExisting = currentRow
        ? items.find(item => item.name === currentRow.name && !!item.custom === !!currentRow.custom)
        : null
    let inheritedUid = false
    const values = items.map((item, itemIndex) => {
        if (currentRow && item === matchedExisting && !inheritedUid) {
            inheritedUid = true
            currentRow.vid = item.vid || ''
            currentRow.groupKey = payload.groupKey
            currentRow.groupName = payload.groupName
            return currentRow
        }
        if (currentRow && !matchedExisting && !inheritedUid && itemIndex === 0) {
            inheritedUid = true
            return newValue({
                uid: currentRow.uid,
                name: item.name,
                vid: item.vid || '',
                custom: !!item.custom,
                groupKey: payload.groupKey,
                groupName: payload.groupName
            })
        }
        return newValue({
            name: item.name,
            vid: item.vid || '',
            custom: !!item.custom,
            groupKey: payload.groupKey,
            groupName: payload.groupName
        })
    })
    current.splice(index, 1, ...values)
}
const removePropRow = (propName, index) => {
    selections[propName].splice(index, 1)
}
const groupLabel = (group) => {
    const names = (group.propNames || []).join('+') || '无销售属性'
    return names + '（' + (group.count || 0) + '个商品）'
}
const optionLabel = (prop, value) => {
    if (value.supportedCount === undefined) {
        return value.name
    }
    const missing = (activeGroup.value?.count || 0) - value.supportedCount
    return missing > 0 ? value.name + '（' + missing + '个商品无此值）' : value.name
}

// 兼容后端把共同值返回成字符串数组
const normalizeOption = (opt) => (typeof opt === 'string'
    ? { name: opt, vid: '', img: '' }
    : {
        name: opt.name || '',
        vid: opt.vid || '',
        img: opt.img || '',
        supportedCount: opt.supportedCount
    })
// 尺码分组：groupKey 形如 -1-xxx 的为「自定义」分组，支持输入自定义尺码
const normalizeSizeGroup = (group) => {
    const groupKey = group.groupKey || group.value || ''
    const groupName = group.groupName || group.name || groupKey
    return {
        groupKey,
        groupName,
        allowCustom: !!group.allowCustom || /^-1-/.test(groupKey) || groupName.includes('自定义'),
        supportedCount: group.supportedCount,
        // 标准尺码分组里的 other(-1) 占位值由「自定义」分组承接，不在列表展示
        options: (group.options || []).map(normalizeOption).filter(opt => opt.name && opt.name !== 'other')
    }
}
// 后端返回 saleProp 结构时优先用 props；仅返回共同值（旧版）时按普通多选属性兜底
const normalizeProp = (prop, commonValues) => {
    const groups = (prop.groups || []).map(normalizeSizeGroup)
    // 未返回分组时按普通多选属性渲染，避免尺码分组弹窗为空无法选择
    const type = prop.type === 'sizeGroup' && groups.length ? 'sizeGroup' : 'multiCheck'
    const fallback = (commonValues[prop.name] || []).map(normalizeOption)
    let options = (prop.options && prop.options.length ? prop.options : fallback).map(normalizeOption)
    if (!options.length && groups.length) {
        options = groups.flatMap(group => group.options)
    }
    return {
        name: prop.name,
        pid: prop.pid || '',
        type,
        isColor: prop.isColor !== undefined ? !!prop.isColor : isColorProp(prop.name),
        allowCustom: !!prop.allowCustom,
        customMaxLength: prop.customMaxLength || 130,
        customMaxCount: prop.customMaxCount || 24,
        supportsRemark: type === 'sizeGroup' ? true : !!prop.supportsRemark,
        remarkMaxLength: prop.remarkMaxLength || 30,
        supportsImage: !!prop.supportsImage,
        options,
        groups
    }
}
// 销售规格字段随分组返回（不同商品结构的字段集可能不同），接口在顶层返回时作为兜底
const normalizeGroups = (groups = [], defaultSkuFields = [], defaultDependFields = []) => groups.map(group => {
    const commonValues = {}
    Object.entries(group.commonValues || {}).forEach(([propName, values]) => {
        commonValues[propName] = (values || []).map(value => (typeof value === 'string' ? { name: value } : value))
    })
    const props = Array.isArray(group.props) && group.props.length
        ? group.props.map(prop => normalizeProp(prop, commonValues))
        : Object.keys(commonValues).map(name => normalizeProp({ name }, commonValues))
    return {
        ...group,
        commonValues,
        props,
        propNames: group.propNames && group.propNames.length ? group.propNames : props.map(prop => prop.name),
        skuFields: normalizeSkuFields(
            Array.isArray(group.skuFields) && group.skuFields.length ? group.skuFields : defaultSkuFields
        ),
        dependFields: normalizeDependFields(
            Array.isArray(group.dependFields) && group.dependFields.length ? group.dependFields : defaultDependFields
        )
    }
})

const resetSelections = () => {
    Object.keys(selections).forEach(key => delete selections[key])
    activeProps.value.forEach(prop => {
        selections[prop.name] = []
    })
}

const loadSkuProps = () => {
    if (loadingProps.value) {
        return
    }
    loadingProps.value = true
    request.post('/api/v1/batch-update-sku-add/get-sku-props', {
        filterForm: formShopRef.value?.form
    }).then(response => {
        loadingProps.value = false
        if (response.data.code !== 0) {
            ElMessage.error(response.data.msg || '读取商品销售属性失败')
            return
        }
        const data = response.data.data || {}
        propGroups.value = normalizeGroups(data.groups || [], data.skuFields || [], data.dependFields || [])
        propTotal.value = data.total || 0
        // 默认选中商品数最多且有可选值的分组
        const sorted = [...propGroups.value].sort((a, b) => (b.count || 0) - (a.count || 0))
        const target = sorted.find(group => !group.empty) || sorted[0]
        activeSignature.value = target?.signature || ''
        lastActiveSignature = activeSignature.value
        resetSelections()
        syncBatchValues()
        tableDataPreview.value = []
        if (!propGroups.value.length) {
            ElMessage.warning('没有读取到商品的销售属性')
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹
        loadingProps.value = false
    })
}

// 当前已选销售属性值里是否有用户填过的内容（属性值/属性图/备注）
const hasFilledSelections = () => Object.values(selections)
    .some(list => (list || []).some(item => item.name || item.img || item.remark))

// 切换分组后清空已选销售属性值与预览，避免沿用其他分组的属性值
// 已填过内容时先二次确认，取消则回退到原分组，保留已填数据
let lastActiveSignature = ''
const handleGroupChange = (signature) => {
    const nextSignature = signature === undefined ? activeSignature.value : signature
    const apply = () => {
        lastActiveSignature = nextSignature
        activeSignature.value = nextSignature
        resetSelections()
        syncBatchValues()
        tableDataPreview.value = []
    }
    if (!hasFilledSelections()) {
        apply()
        return
    }
    // el-select 的 v-model 先于 @change 更新，先回退下拉框，确认后再真正切换
    activeSignature.value = lastActiveSignature
    ElMessageBox.confirm('切换「销售属性组合」后，已填写的销售属性值、属性图、备注及SKU参数将被清空，确定切换？', '提示', {
        confirmButtonText: '确定切换',
        cancelButtonText: '取消',
        type: 'warning'
    }).then(apply).catch(() => { })
}

let propsTimer = null
const formShopChange = () => {
    tableDataPreview.value = []
    if (propsTimer) {
        clearTimeout(propsTimer)
    }
    propsTimer = setTimeout(() => {
        loadSkuProps()
    }, 500)
}

// 修改内容检查
const checkUpdateContent = () => {
    if (!activeGroup.value) {
        ElMessage.error('请先读取并选择商品的销售属性结构')
        return false
    }
    if (activeGroup.value.empty) {
        ElMessage.error('该「销售属性组合」下商品可选的销售属性值没有交集，请改用列表修改')
        return false
    }
    if (!specRows.value.length) {
        ElMessage.error('请选择要新增的销售属性值')
        return false
    }
    // 销售属性值校验：自定义值个数/长度限制、同属性内不可重复
    for (const prop of activeProps.value) {
        const values = (selections[prop.name] || []).filter(item => item.name)
        const customValues = values.filter(item => item.custom)
        if (customValues.length > prop.customMaxCount) {
            ElMessage.error('「' + prop.name + '」自定义值最多' + prop.customMaxCount + '个')
            return false
        }
        for (const item of customValues) {
            if (item.name.length > prop.customMaxLength) {
                ElMessage.error('「' + prop.name + '」自定义值最多' + prop.customMaxLength + '个字符')
                return false
            }
        }
        const names = values.map(item => item.name)
        if (new Set(names).size !== names.length) {
            ElMessage.error('「' + prop.name + '」存在重复的销售属性值')
            return false
        }
    }
    // 每个SKU的参数按 schema 字段规则单独校验（价格/库存/标题/编码/条码等）
    for (const row of specRows.value) {
        const check = validateSkuFields(row.fields, activeFields.value)
        if (!check.ok) {
            const text = row.values.map(item => item.propName + ':' + item.propValue).join('；')
            ElMessage.error('「' + text + '」' + check.msg)
            return false
        }
    }
    return true
}

// 统一提交给后端的修改内容：只提交属性名+值名，附带自定义标记/属性图/属性备注/尺码分组
// pid/vid 与自定义值的负数 vid 由后端按商品最新 schema 解析生成，避免跨商品误用 vid
// 销售规格参数按字段id提交（fields），同时按旧字段名补一份，老后端不需要同步升级
const buildSkuFieldPayload = (row) => {
    const fields = {}
    // 依赖条件不满足的字段（如未按规格设置发货时间时的发货时间）不提交
    visibleFields.value.forEach(field => {
        fields[field.id] = row.fields[field.id]
    })
    const payload = { fields }
    Object.entries(FIELD_LEGACY_KEYS).forEach(([fieldId, key]) => {
        const value = fields[fieldId]
        if (value === null || value === undefined || value === '') {
            payload[key] = key === 'price' ? '0.00' : key === 'quantity' ? 0 : ''
            return
        }
        payload[key] = key === 'price' ? Number(value).toFixed(2)
            : key === 'quantity' ? Number(value)
                : value
    })
    return payload
}

const buildUpdateContent = () => {
    return {
        groupSignature: activeSignature.value,
        propNames: activePropNames.value,
        combos: specRows.value.map(row => ({
            values: row.values.map(item => ({
                propName: item.propName,
                propValue: item.propValue,
                custom: !!item.custom,
                img: item.img || '',
                remark: item.remark || '',
                groupKey: item.groupKey || '',
                groupName: item.groupName || ''
            })),
            ...buildSkuFieldPayload(row)
        })),
        skipExists: updateContentForm.skipExists
    }
}

// 属性图 / 销售规格图片字段：从图片空间选择图片
const pictureSpaceRef = useTemplateRef('pictureSpaceRef')
const editingImage = ref(null)
const openPictureSpace = (target) => {
    if (target.type === 'field' && !target.field.editable) {
        return
    }
    editingImage.value = target
    pictureSpaceRef.value.dialogVisible = true
}
const handlePictureSelected = (url) => {
    const target = editingImage.value
    editingImage.value = null
    if (!target) {
        return
    }
    if (target.type === 'prop') {
        target.value.img = url || ''
    } else {
        target.row.fields[target.field.id] = url || ''
    }
}

// 预览
const loadingPreview = ref(false)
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
        // 后端需逐商品读取 schema 校验属性，商品越多越慢，单独放宽预览超时
        const response = await request.post('/api/v1/batch-update-sku-add/preview', {
            filterForm: formShopRef.value.form,
            updateContentForm: buildUpdateContent()
        }, { timeout: 180000 })
        loadingPreview.value = false
        if (response.data.code === 0) {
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

// 销售规格里的属性值：与淘宝后台一致，备注用括号跟在属性值后面，如「黑色(测试颜色分类备注)」
const specPropText = (row, propName) => {
    const value = row.valueMap[propName] || '-'
    const remark = row.cells[propName]?.remark
    return remark ? value + '(' + remark + ')' : value
}

// 销售属性图片：valueImages 为「属性名 -> 图片地址」映射
const valueImageList = (sku) => Object.entries(sku?.valueImages || {})
    .filter(([, url]) => url)
    .map(([name, url]) => ({ name, url }))

const existingSkuCount = (row) => {
    if (row.existingSkuCount !== undefined && row.existingSkuCount !== null) {
        return row.existingSkuCount
    }
    return (row.existingSkus || []).length
}

// SKU分类展示接口返回的是选项值（如 mainSku），转成中文文案；已是文案时原样展示
const skuQualityLabel = (value) => {
    const option = SKU_QUALITY_OPTIONS.find(item => item.value === value)
    return option ? option.label : value
}

// 结构不同的商品可一键切到它的分组
const canSwitchGroup = (row) => {
    if (row.skipCode !== 'prop_group_mismatch' || !row.signature) {
        return false
    }
    return row.signature !== activeSignature.value && propGroups.value.some(group => group.signature === row.signature)
}
const switchGroup = (signature) => {
    activeSignature.value = signature
    handleGroupChange()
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

// 修改内容/已选销售属性值变化时需重新预览
watch(updateContentForm, () => {
    tableDataPreview.value = []
}, { deep: true })
// 批量填写工具条的取值变化后也要重新预览
watch(batchValues, () => {
    tableDataPreview.value = []
}, { deep: true })
watch(selections, () => {
    tableDataPreview.value = []
}, { deep: true })
// 表格里逐行改销售规格参数后也要重新预览
watch(specRows, () => {
    tableDataPreview.value = []
}, { deep: true })

// 可增加商品数（hasChange 的行），按钮置灰与提交校验共用
const updatableCount = computed(() => tableDataPreview.value.filter(val => val.hasChange).length)

// 开始增加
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
        ElMessage.error('没有可增加SKU的商品')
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
        if (taskTime <= new Date()) {
            ElMessage.error('任务执行时间必须晚于当前时间')
            return
        }
        const repeatText = { 0: '不重复', 1: '每天', 2: '每周', 3: '工作日', 4: '周末' }[executeForm.repeat]
        let msg = '即将创建定时任务：<br />'
        msg += '执行时间：<span class="h-b">' + executeForm.taskTime + '</span><br />'
        msg += '重复周期：<span class="h-b">' + repeatText + '</span><br />'
        msg += '增加商品数：<span class="h-b">' + updatableCount.value + '</span> 个<br />'
        msg += '确定创建？'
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

    let msg = '即将为<span class="h-b">' + updatableCount.value + '</span>个商品新增SKU'
    if (props.quotaStatus.dailyLimit > 0) {
        msg += '，批量增加SKU今日限额<span class="h-b">' + props.quotaStatus.dailyLimit + '</span>个'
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
            const response = await request.get('/api/v1/batch-update-sku-add/task-progress', {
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
            } else if (data.status === 'complete' || data.status === 'error') {
                percentage.value = data.status === 'complete' ? 100 : (isRow ? rowPercentage : (data.progress || 0))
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
        const response = await request.post('/api/v1/batch-update-sku-add/create-task', {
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
        const response = await request.post('/api/v1/batch-update-sku-add/create-scheduled-task', {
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

// 修改内容里带图片URL时，按原位置拆成文字/图片片段，图片紧跟对应文字展示，不再显示长链接
const RECORD_IMAGE_URL_RE = /https?:\/\/[^\s"'<>()（）]+?\.(?:jpg|jpeg|png|gif|webp)(?:\?[^\s"'<>()（）]*)?/gi

const decorateRecord = (row) => {
    const text = String(row.updateContentText || '')
    const segments = []
    const imageUrls = []
    // 正则带 g 标志，逐行重新匹配前重置位置
    RECORD_IMAGE_URL_RE.lastIndex = 0
    let lastIndex = 0
    let match
    while ((match = RECORD_IMAGE_URL_RE.exec(text))) {
        if (match.index > lastIndex) {
            segments.push({ type: 'text', text: text.slice(lastIndex, match.index) })
        }
        segments.push({ type: 'image', url: match[0], index: imageUrls.length })
        imageUrls.push(match[0])
        lastIndex = match.index + match[0].length
    }
    if (lastIndex < text.length) {
        segments.push({ type: 'text', text: text.slice(lastIndex) })
    }
    return {
        ...row,
        contentSegments: segments,
        contentImageUrls: imageUrls
    }
}

const getShopRecord = (showSuccess = false) => {
    request.post('/api/v1/batch-update-sku-add/get-shop-record', {
        page: currentPageRecord.value,
        pageSize: pageSizeRecord.value
    }).then(response => {
        tableDataRecord.value = (response.data.data.rows || []).map(decorateRecord)
        totalRecord.value = response.data.data.total || 0
        if ((response.data.data.activeCount || 0) > 0) {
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
    request.post('/api/v1/batch-update-sku-add/cancel-task', {
        taskId: taskId
    }).then(response => {
        if (response.data.code === 0) {
            ElMessage.success('任务已取消')
            if (currentTaskId.value == taskId) {
                stopPolling()
                currentTaskId.value = null
                saveCompleteMsg.value = '任务已取消'
            }
            getShopRecord()
        } else {
            ElMessage.error(response.data.msg || '取消失败')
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
    if (propsTimer) {
        clearTimeout(propsTimer)
    }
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

/* 修改记录里的图片：按原文位置内联展示缩略图 + 复制链接按钮 */
.record-content {
    line-height: 1.8;
    word-break: break-word;
}

.record-image-item {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin: 0 4px;
    vertical-align: middle;
}

.record-pic {
    width: 36px;
    height: 36px;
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
    font-size: 13px;
    flex-shrink: 0;
    text-align: left;
}

.prop-block {
    padding-left: 20px;
    margin-bottom: 10px;
}

.prop-block:last-child {
    margin-bottom: 0;
}

.prop-block-title {
    color: #303133;
    font-size: 13px;
    margin-bottom: 8px;
}

/* 属性值按容器宽度自适应：宽度足够时一行多个，不够时自动回落为一行一个 */
.prop-block-body {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(430px, 100%), 1fr));
    align-items: center;
    gap: 8px 16px;
}

.prop-custom-tip {
    margin-left: 10px;
}

.prop-img-picker {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    cursor: pointer;
}

.prop-img-picker.is-disabled {
    cursor: not-allowed;
    opacity: 0.6;
}

.prop-img {
    display: block;
    width: 32px;
    height: 32px;
    border-radius: 4px;
    object-fit: cover;
}

.prop-img-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 1px dashed #dcdfe6;
    border-radius: 4px;
    background: #fafafa;
    color: #a8abb2;
    box-sizing: border-box;
}

.prop-img-empty:hover {
    border-color: #409eff;
    color: #409eff;
}

.prop-size-input {
    flex: 1 1 180px;
    min-width: 140px;
    width: auto;
    cursor: pointer;
}

.prop-remark-input {
    flex: 0 1 200px;
    min-width: 110px;
    width: auto;
}

/* 属性值控件占满所在单元格的剩余宽度，保证多列时行内对齐 */
.prop-value-select,
.prop-value-row :deep(.cvp-trigger) {
    flex: 1 1 160px;
    min-width: 120px;
    width: auto;
}

.spec-prop-cell {
    display: flex;
    align-items: center;
    gap: 4px;
}

/* 销售规格表头：字段名 + 必填星号 + schema 提示 */
.field-header {
    display: inline-flex;
    align-items: center;
    gap: 2px;
}

.field-required {
    color: #f56c6c;
}

.field-tip-icon {
    color: #909399;
    cursor: help;
    font-size: 13px;
}

.field-tips {
    line-height: 1.6;
    word-break: break-word;
}

.field-tips :deep(p) {
    margin: 0 0 6px;
}

.field-tips :deep(img) {
    max-width: 100%;
    height: auto;
}

.spec-prop-img {
    width: 28px;
    height: 28px;
    border-radius: 3px;
    flex-shrink: 0;
}

.prop-value-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}

.prop-value-del {
    cursor: pointer;
    color: #909399;
    font-size: 16px;
}

.prop-value-del:hover {
    color: #f56c6c;
}

.prop-add-btn {
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: 4px;
}

.rule-tip {
    color: #909399;
    font-size: 12px;
    padding-left: 20px;
    margin-bottom: 8px;
}

.rule-tip.warn {
    color: #e6a23c;
}

.sku-line {
    display: flex;
    align-items: center;
    min-height: 28px;
    line-height: 1.6;
    font-size: 12px;
    color: #606266;
}

.sku-thumb {
    width: 24px;
    height: 24px;
    margin-right: 4px;
    border: 1px solid #ebeef5;
    border-radius: 3px;
    flex-shrink: 0;
}

.sku-new {
    color: #FF9900;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.item-meta {
    font-size: 12px;
    color: #909399;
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
