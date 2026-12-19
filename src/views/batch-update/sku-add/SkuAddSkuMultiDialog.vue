<template>
    <el-dialog v-model="dialogVisible" title="批量新增SKU" width="1040">
        <el-empty v-if="!normalizedSaleProps.length" description="未读取到该商品的销售属性，请重新读取后再试"
            :image-size="60" />
        <template v-else>
            <el-divider content-position="left">销售属性</el-divider>
            <div v-for="prop in normalizedSaleProps" :key="prop.pid || prop.name" class="prop-block">
                <div class="prop-block-title">
                    {{ prop.name }}
                    <span class="gray-tip">（已选 {{ selectedCount(prop.name) }}）</span>
                    <span v-if="prop.allowCustom" class="gray-tip prop-custom-tip">支持自定义输入</span>
                </div>
                <div class="prop-block-body">
                    <div v-for="(value, index) in (selections[prop.name] || [])" :key="value.uid" class="prop-value-row">
                        <div v-if="prop.supportsImage" class="prop-img-picker"
                            @click="openPictureSpace({ type: 'prop', value })">
                            <img v-if="value.img" :src="getPictureThumbUrl(value.img, '40x40')" class="prop-img" />
                            <div v-else class="prop-img-empty">
                                <el-icon>
                                    <Picture />
                                </el-icon>
                            </div>
                        </div>
                        <ColorValuePicker v-if="prop.isColor" v-model="value.name"
                            :groups="colorPickerGroups(prop, index)" :allow-custom="prop.allowCustom"
                            :placeholder="'请选择' + prop.name"
                            @update:model-value="() => onValueChange(prop, value)" />
                        <SizeGroupPicker v-else-if="prop.type === 'sizeGroup'" :groups="prop.groups"
                            :current-values="value.name ? [value] : []" :selected-values="selections[prop.name] || []"
                            :prop-name="prop.name" :total-count="0" :custom-max-length="prop.customMaxLength"
                            @confirm="(payload) => applySizeSelection(prop, index, payload)">
                            <el-input :model-value="value.name" readonly class="prop-size-input"
                                :placeholder="'请选择' + prop.name" />
                        </SizeGroupPicker>
                        <el-select v-else v-model="value.name" filterable clearable :allow-create="prop.allowCustom"
                            default-first-option :placeholder="'请选择' + prop.name" class="prop-value-select"
                            @change="() => onValueChange(prop, value)">
                            <el-option v-for="opt in rowOptions(prop, index)" :key="opt.name" :value="opt.name"
                                :label="optionLabel(prop, opt)" />
                        </el-select>
                        <el-input v-if="prop.supportsRemark" v-model="value.remark" class="prop-remark-input"
                            :maxlength="prop.remarkMaxLength" clearable placeholder="备注(可选)" />
                        <el-icon class="prop-value-del" @click="removePropRow(prop.name, index)">
                            <Delete />
                        </el-icon>
                    </div>
                    <el-button class="prop-add-btn" :icon="Plus" @click="addPropRow(prop)" />
                </div>
                <div v-if="!prop.options.length && !prop.groups.length" class="gray-tip">该销售属性暂无可用属性值</div>
            </div>

            <el-divider content-position="left">销售规格</el-divider>
            <div v-if="batchFields.length" class="batch-row">
                <template v-for="field in batchFields" :key="field.id">
                    <span class="filter-label">{{ field.name }}</span>
                    <el-input-number v-model="batchValues[field.id]" :min="numberBounds(field).min"
                        :max="numberBounds(field).max" :precision="numberBounds(field).precision"
                        controls-position="right" size="small" style="width:130px" />
                </template>
                <el-button size="small" plain :disabled="!specRows.length" @click="fillAllRows">批量填写</el-button>
                <span class="gray-tip">批量填写会把值填入全部SKU行</span>
            </div>
            <!-- <div v-if="hiddenFieldNames.length" class="gray-tip batch-row">
                当前商品的「{{ hiddenFieldNames.join('」「') }}」按商品统一设置，无需按SKU填写，已隐藏
            </div> -->
            <el-table :data="specRows" size="small" border max-height="320" empty-text="请先选择销售属性值">
                <el-table-column type="index" label="序号" width="55" />
                <el-table-column v-for="prop in normalizedSaleProps" :key="prop.name" :label="prop.name" min-width="130">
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
            <div class="gray-tip spec-summary">共 {{ specRows.length }} 个SKU，每行参数可单独填写</div>
        </template>
        <template #footer>
            <el-button @click="dialogVisible = false">取消</el-button>
            <el-button type="primary" :disabled="!normalizedSaleProps.length" @click="confirm">确定</el-button>
        </template>
        <PictureSpace ref="pictureSpaceRef" @get-selection-picture="handlePictureSelected" />
    </el-dialog>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import ColorValuePicker from './ColorValuePicker.vue'
import SizeGroupPicker from './SizeGroupPicker.vue'
import PictureSpace from '@/components/PictureSpace.vue'
import { getPictureThumbUrl } from '@/utils/index'
import { Picture, InfoFilled, Plus, Delete } from '@element-plus/icons-vue'
import {
    buildCombos, comboText, comboKey, isColorProp, groupColorOptions,
    DEFAULT_SKU_FIELDS, FIELD_LEGACY_KEYS, normalizeDependFields,
    resolveSkuField, validateSkuFields, isBatchFillable
} from './skuAddSchema'

const props = defineProps({
    // 该商品的销售属性定义（来自 get-sku-props）
    saleProps: { type: Array, default: () => [] },
    // 该商品宝贝级依赖字段取值（来自 get-sku-props），用于求 depend 表达式
    dependFields: { type: Array, default: () => [] },
    // 该商品销售规格可填字段（来自 get-sku-props），未返回时用默认字段兜底
    skuFields: { type: Array, default: () => [] },
    // 已存在的销售规格组合键（已有SKU + 本行已添加的SKU），用于重复校验
    existingKeys: { type: Array, default: () => [] }
})
// 一次可生成多个SKU，回调参数为SKU数组
const emit = defineEmits(['confirm'])

const dialogVisible = ref(false)
defineExpose({
    dialogVisible
})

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
// 与范围修改保持一致的销售属性归一化：类型/自定义/备注/属性图/尺码分组
const normalizeProp = (prop) => {
    const groups = (prop.groups || []).map(normalizeSizeGroup)
    // 未返回分组时按普通属性渲染，避免尺码分组弹窗为空无法选择
    const type = prop.type === 'sizeGroup' && groups.length ? 'sizeGroup' : 'multiCheck'
    let options = (prop.options || []).map(normalizeOption)
    if (!options.length && groups.length) {
        options = groups.flatMap(group => group.options)
    }
    return {
        name: prop.name || '',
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
const normalizedSaleProps = computed(() => (props.saleProps || [])
    .filter(prop => prop && prop.name)
    .map(normalizeProp))

// ========== SKU参数字段：与范围修改一致，按 schema 字段驱动，接口未返回时用默认字段兜底 ==========
const dependContext = computed(() => {
    const context = {}
    normalizeDependFields(props.dependFields).forEach(dep => {
        context[dep.id] = dep.value
    })
    return context
})
const baseFields = computed(() => (props.skuFields?.length ? props.skuFields : DEFAULT_SKU_FIELDS))
const activeFields = computed(() => baseFields.value.map(field => resolveSkuField(field, dependContext.value)))
const visibleFields = computed(() => activeFields.value.filter(field => field.visible !== false))
const batchFields = computed(() => visibleFields.value.filter(isBatchFillable))
const hiddenFieldNames = computed(() => activeFields.value
    .filter(field => field.visible === false)
    .map(field => field.name))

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

// ========== 销售属性多选：每个属性可添加多行属性值，生成笛卡尔积销售规格 ==========
const selections = reactive({})
const batchValues = reactive({})

// 已选属性值的稳定标识：修改属性值名称时保持不变，保证对应规格行已填数据不丢失
let valueUidSeed = 0
const nextValueUid = () => 'v' + (++valueUidSeed)
const newValue = (extra = {}) => ({
    uid: nextValueUid(), name: '', vid: '', custom: false, img: '', remark: '',
    groupKey: '', groupName: '', ...extra
})

const propOptions = (prop) => prop.type === 'sizeGroup'
    ? (prop.groups || []).flatMap(group => group.options || [])
    : (prop.options || [])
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
const optionLabel = (prop, value) => value.name

// 标准值命中则记录 vid，未命中且允许自定义时按自定义值提交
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

const addPropRow = (prop) => {
    if (!selections[prop.name]) {
        selections[prop.name] = []
    }
    if (selections[prop.name].some(item => !item.name)) {
        return
    }
    selections[prop.name].push(newValue())
}
const removePropRow = (propName, index) => {
    if (selections[propName]) {
        selections[propName].splice(index, 1)
    }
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
        // 切换分组：原分组尺码及对应SKU数据清空，仅保留本次所选尺码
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

// 已选销售属性值的全部组合，即生成的销售规格行
const comboRows = computed(() => buildCombos(selections))
// 规格行标识：优先按已选值的稳定 uid 匹配，修改属性值名称时仍能复用旧行已填数据
const specRowKey = (combo) => combo
    .map(item => item.propName + ':' + (item.uid || item.propValue))
    .sort()
    .join(';')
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

// 批量填写工具条按当前字段初始化取值
const syncBatchValues = () => {
    batchFields.value.forEach(field => {
        if (batchValues[field.id] === undefined) {
            batchValues[field.id] = null
        }
    })
}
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

const resetForm = () => {
    Object.keys(selections).forEach(key => delete selections[key])
    normalizedSaleProps.value.forEach(prop => {
        selections[prop.name] = [newValue()]
    })
    Object.keys(batchValues).forEach(key => delete batchValues[key])
    syncBatchValues()
    specRows.value = []
}

watch(dialogVisible, (visible) => {
    if (visible) {
        resetForm()
    }
})
// 弹窗打开期间商品销售属性变化（如重新读取）时重置已选值，避免沿用旧商品的属性值
watch(normalizedSaleProps, () => {
    if (dialogVisible.value) {
        resetForm()
    }
})

// 销售规格里的属性值：与淘宝后台一致，备注用括号跟在属性值后面，如「黑色(测试颜色分类备注)」
const specPropText = (row, propName) => {
    const value = row.valueMap[propName] || '-'
    const remark = row.cells[propName]?.remark
    return remark ? value + '(' + remark + ')' : value
}

// 属性图 / 销售规格图片字段：从图片空间选择图片
const pictureSpaceRef = ref(null)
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

// 销售属性值校验：各属性可只填其一（至少填一个属性）、自定义值个数/长度限制、同属性内不可重复
const validateSelections = () => {
    let selectedPropCount = 0
    for (const prop of normalizedSaleProps.value) {
        const values = (selections[prop.name] || []).filter(item => String(item.name || '').trim())
        if (!values.length) {
            continue
        }
        selectedPropCount++
        const customValues = values.filter(item => item.custom)
        if (customValues.length > prop.customMaxCount) {
            ElMessage.error('「' + prop.name + '」自定义值最多' + prop.customMaxCount + '个')
            return false
        }
        for (const item of customValues) {
            if (String(item.name).trim().length > prop.customMaxLength) {
                ElMessage.error('「' + prop.name + '」自定义值最多' + prop.customMaxLength + '个字符')
                return false
            }
        }
        const names = values.map(item => String(item.name).trim())
        if (new Set(names).size !== names.length) {
            ElMessage.error('「' + prop.name + '」存在重复的销售属性值')
            return false
        }
    }
    if (!selectedPropCount) {
        ElMessage.error('请至少选择一个销售属性值')
        return false
    }
    return true
}

// 提交给后端的SKU参数：按字段id提交，同时按旧字段名补一份，与范围修改一致
const buildSkuFieldPayload = (rowFields) => {
    const fields = {}
    visibleFields.value.forEach(field => {
        fields[field.id] = rowFields[field.id]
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

const confirm = () => {
    if (!normalizedSaleProps.value.length) {
        ElMessage.error('未读取到该商品的销售属性，请重新读取后再试')
        return
    }
    if (!validateSelections()) {
        return
    }
    if (!specRows.value.length) {
        ElMessage.error('请先选择要新增的销售属性值')
        return
    }
    for (const row of specRows.value) {
        const check = validateSkuFields(row.fields, activeFields.value)
        if (!check.ok) {
            const text = row.values.map(item => item.propName + ':' + item.propValue).join('；')
            ElMessage.error('「' + text + '」' + check.msg)
            return
        }
    }
    const duplicate = specRows.value.find(row => props.existingKeys.includes(comboKey(row.values)))
    if (duplicate) {
        ElMessage.error('销售规格「' + comboText(duplicate.values) + '」已存在')
        return
    }
    const skus = specRows.value.map(row => {
        const values = row.values.map(item => ({
            propName: item.propName,
            propValue: String(item.propValue || '').trim(),
            custom: !!item.custom,
            img: item.img || '',
            remark: String(item.remark || '').trim(),
            groupKey: item.groupKey || '',
            groupName: item.groupName || ''
        }))
        return {
            values,
            propertiesName: comboText(values),
            ...buildSkuFieldPayload(row.fields)
        }
    })
    emit('confirm', skus)
    dialogVisible.value = false
}
</script>

<style scoped>
.gray-tip {
    color: #909399;
    font-size: 12px;
    line-height: 1.6;
}

.prop-block {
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

.prop-value-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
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

.prop-value-select,
.prop-value-row :deep(.cvp-trigger) {
    flex: 1 1 160px;
    min-width: 120px;
    width: auto;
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

.prop-value-del {
    cursor: pointer;
    color: #909399;
    font-size: 16px;
    flex-shrink: 0;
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

.batch-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    margin-bottom: 8px;
}

.filter-label {
    display: inline-block;
    color: #606266;
    font-size: 13px;
    flex-shrink: 0;
    margin-left: 10px;
}

.filter-label:first-child {
    margin-left: 0;
}

.spec-prop-cell {
    display: flex;
    align-items: center;
    gap: 4px;
}

.spec-prop-img {
    width: 28px;
    height: 28px;
    border-radius: 3px;
    flex-shrink: 0;
}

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

.spec-summary {
    margin-top: 8px;
}
</style>
