<template>
    <!-- 与淘宝后台一致的尺码选择弹窗：左侧尺码分组、右侧该分组下的尺码值 -->
    <el-popover v-model:visible="visible" trigger="click" placement="bottom-start" :width="620" :show-arrow="false"
        popper-class="size-group-picker-popper">
        <template #reference>
            <slot />
        </template>
        <div class="sgp-panel">
            <div class="sgp-header">
                <span v-if="isMultiple" class="sgp-selected-count">已选 {{ selectedTotalCount }} 个</span>
                <el-button type="primary" size="small" @click="confirm">确定</el-button>
                <el-button size="small" @click="visible = false">取消</el-button>
                <el-icon class="sgp-close" @click="visible = false">
                    <Close />
                </el-icon>
            </div>
            <div class="sgp-alert">
                <el-icon>
                    <InfoFilled />
                </el-icon>
                <span>切换分组会清空您已勾选{{ propName }}与SKU数据，请谨慎操作</span>
            </div>
            <div class="sgp-body">
                <div class="sgp-groups">
                    <div v-for="group in groups" :key="group.groupKey" class="sgp-group"
                        :class="{ 'is-active': group.groupKey === activeKey }" @click="selectGroup(group.groupKey)">
                        <span class="sgp-group-name">{{ group.groupName }}</span>
                        <span v-if="isPartial(group)" class="sgp-group-tip">部分商品无此分组</span>
                    </div>
                </div>
                <div class="sgp-values">
                    <template v-if="activeGroup && !activeGroup.allowCustom">
                        <div v-if="isMultiple" class="sgp-toolbar">
                            <span class="sgp-toolbar-btn" @click="selectAll">全选</span>
                            <span class="sgp-toolbar-btn" @click="selectNone">全不选</span>
                        </div>
                        <div class="sgp-value-grid">
                            <div v-for="opt in activeGroup.options" :key="opt.name" class="sgp-value"
                                :class="{
                                    'is-checked': isChecked(opt.name),
                                    'is-disabled': isDisabled(opt.name),
                                    'is-multiple': isMultiple
                                }"
                                @click="selectValue(opt.name)">
                                <span class="sgp-check">
                                    <el-icon v-if="isMultiple && isChecked(opt.name)" class="sgp-check-icon">
                                        <Check />
                                    </el-icon>
                                </span>
                                <span class="sgp-value-text" :title="optionLabel(opt)">{{ optionLabel(opt) }}</span>
                            </div>
                        </div>
                    </template>
                    <template v-else-if="activeGroup">
                        <div class="sgp-custom-row">
                            <el-input v-model="customValue" :maxlength="customMaxLength" clearable
                                placeholder="请输入自定义尺码，如 160/80A111" @keydown.enter.prevent="addCustom" />
                            <el-button size="small" plain @click="addCustom">添加</el-button>
                        </div>
                        <div v-if="customList.length" class="sgp-custom-list">
                            <el-tag v-for="name in customList" :key="name" closable
                                @close="removeCustom(name)">{{ name }}</el-tag>
                        </div>
                        <div class="sgp-empty-tip">
                            自定义尺码填写后点击「添加」，{{ isMultiple ? '可批量添加多个' : '每次只能选择一个尺码' }}
                        </div>
                    </template>
                    <div v-else class="sgp-empty-tip">暂无可选分组</div>
                </div>
            </div>
        </div>
    </el-popover>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Check, Close, InfoFilled } from '@element-plus/icons-vue'

const props = defineProps({
    // 尺码分组：[{ groupKey, groupName, allowCustom, supportedCount, options: [{ name, vid, supportedCount }] }]
    groups: { type: Array, default: () => [] },
    // 当前行已选的尺码值：[{ name, groupKey, custom }]，为空表示新增行（可多选批量新增）
    currentValues: { type: Array, default: () => [] },
    // 当前属性下所有行已选的尺码值，用于置灰已选择过的尺码并确定原分组
    selectedValues: { type: Array, default: () => [] },
    propName: { type: String, default: '尺码' },
    // 当前销售属性组合下的商品总数，用于提示分组/尺码的覆盖情况
    totalCount: { type: Number, default: 0 },
    customMaxLength: { type: Number, default: 130 }
})
const emit = defineEmits(['confirm'])

const visible = ref(false)
const activeKey = ref('')
// 打开弹窗时的分组，用于判断确认时是否切换了分组
const originalGroupKey = ref('')
// 当前勾选：多选可多个，单选最多一个；已选择过的尺码通过 disabled 状态单独展示
const checked = ref([])
const customList = ref([])
const customValue = ref('')

// 新增输入框（当前行没有值）可多选批量新增，已有值的输入框为单选
const isMultiple = computed(() => !(props.currentValues || []).some(item => item.name))
const activeGroup = computed(() => props.groups.find(group => group.groupKey === activeKey.value))
const currentName = computed(() => (props.currentValues || [])[0]?.name || '')
const allSelectedValues = computed(() => props.selectedValues?.length ? props.selectedValues : (props.currentValues || []))

// 其他行已选择的尺码置为 disabled，当前行自己的值保持可操作
const disabledNames = computed(() => {
    const names = new Set()
    allSelectedValues.value.forEach(item => {
        if (item.name && item.name !== currentName.value) {
            names.add(item.name)
        }
    })
    return names
})

// 弹窗内展示的已选总数：其他行已选 + 本次新勾选
const selectedTotalCount = computed(() => {
    const names = new Set()
    allSelectedValues.value.forEach(item => {
        if (item.name) {
            names.add(item.name)
        }
    })
    checked.value.forEach(name => names.add(name))
    customList.value.forEach(name => names.add(name))
    return names.size
})

const syncCurrent = () => {
    checked.value = []
    customList.value = []
    customValue.value = ''
    if (isMultiple.value) {
        return
    }
    const current = (props.currentValues || [])[0]
    const group = activeGroup.value
    if (!current?.name || !group) {
        return
    }
    if (current.custom) {
        if (group.allowCustom) {
            customList.value = [current.name]
        }
        return
    }
    if ((group.options || []).some(opt => opt.name === current.name)) {
        checked.value = [current.name]
    }
}

// 打开弹窗时以已选值所在分组为准，没有已选值则停在第一个分组
watch(visible, (val) => {
    if (!val) {
        return
    }
    const current = props.currentValues || []
    const currentGroupKey = current.find(item => item.groupKey)?.groupKey
        || allSelectedValues.value.find(item => item.groupKey)?.groupKey
    activeKey.value = currentGroupKey || props.groups[0]?.groupKey || ''
    originalGroupKey.value = activeKey.value
    syncCurrent()
})

const selectGroup = (groupKey) => {
    if (groupKey === activeKey.value) {
        return
    }
    activeKey.value = groupKey
    syncCurrent()
}

const isPartial = (group) => props.totalCount > 0
    && group.supportedCount !== undefined
    && group.supportedCount < props.totalCount

const optionLabel = (opt) => {
    if (props.totalCount <= 0 || opt.supportedCount === undefined) {
        return opt.name
    }
    const missing = props.totalCount - opt.supportedCount
    return missing > 0 ? opt.name + '（' + missing + '个商品无此值）' : opt.name
}

const isDisabled = (name) => disabledNames.value.has(name)
const isChecked = (name) => isDisabled(name) || checked.value.includes(name)

// 新增行可多选，已有行单选；已选择过的尺码不可点击
const selectValue = (name) => {
    if (isDisabled(name)) {
        return
    }
    if (isMultiple.value) {
        checked.value = checked.value.includes(name)
            ? checked.value.filter(item => item !== name)
            : [...checked.value, name]
        return
    }
    checked.value = [name]
}

// 全选/全不选仅作用于新增行，已选择过的尺码保持 disabled
const selectAll = () => {
    checked.value = (activeGroup.value?.options || [])
        .map(opt => opt.name)
        .filter(name => !isDisabled(name))
}
const selectNone = () => {
    checked.value = []
}

const addCustom = () => {
    const text = customValue.value.trim()
    if (!text) {
        return
    }
    if (text.length > props.customMaxLength) {
        ElMessage.warning('自定义' + props.propName + '最多' + props.customMaxLength + '个字符')
        return
    }
    if (disabledNames.value.has(text)) {
        ElMessage.warning(props.propName + '「' + text + '」已选择')
        return
    }
    if (isMultiple.value) {
        if (customList.value.includes(text)) {
            ElMessage.warning('自定义' + props.propName + '「' + text + '」已添加')
            return
        }
        customList.value = [...customList.value, text]
    } else {
        customList.value = [text]
    }
    customValue.value = ''
}

const removeCustom = (name) => {
    customList.value = customList.value.filter(item => item !== name)
}

// 当前分组找不到时回退到已选值所在分组/首个分组，避免点「确定」没有任何反应
const resolveGroup = () => activeGroup.value
    || props.groups.find(group => (props.currentValues || []).some(item => item.groupKey === group.groupKey))
    || props.groups[0]

const confirm = async () => {
    const group = resolveGroup()
    if (!group) {
        ElMessage.warning('暂无可选的' + props.propName + '分组')
        return
    }
    let values = []
    if (group.allowCustom) {
        if (!customList.value.length) {
            ElMessage.warning('请添加自定义' + props.propName)
            return
        }
        values = customList.value.map(name => ({ name, vid: '', custom: true }))
    } else {
        if (!checked.value.length) {
            ElMessage.warning('请选择' + props.propName)
            return
        }
        values = checked.value.map(name => ({
            name,
            vid: group.options.find(opt => opt.name === name)?.vid || '',
            custom: false
        }))
    }
    const oldGroupKey = originalGroupKey.value
    const groupChanged = !!oldGroupKey && oldGroupKey !== group.groupKey
    if (groupChanged) {
        const oldGroupName = props.groups.find(item => item.groupKey === oldGroupKey)?.groupName || oldGroupKey
        try {
            await ElMessageBox.confirm(
                '“' + oldGroupName + '” 将更换成 “' + group.groupName + '”，'
                + oldGroupName + props.propName + '及sku数据将被清空，确认更换？',
                '确认操作',
                { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
            )
        } catch {
            return
        }
    }
    emit('confirm', {
        groupKey: group.groupKey,
        groupName: group.groupName,
        values,
        groupChanged
    })
    visible.value = false
}
</script>

<style scoped>
.sgp-panel {
    font-size: 13px;
    color: #303133;
}

.sgp-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 0 8px;
}

.sgp-selected-count {
    margin-right: 4px;
    color: #303133;
    font-size: 13px;
}

.sgp-close {
    margin-left: auto;
    color: #909399;
    font-size: 16px;
    cursor: pointer;
}

.sgp-close:hover {
    color: #606266;
}

.sgp-alert {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    margin-bottom: 8px;
    border-radius: 4px;
    background: #ecf5ff;
    color: #606266;
    font-size: 12px;
}

.sgp-alert .el-icon {
    color: #409eff;
}

.sgp-body {
    display: flex;
    height: 300px;
    border-top: 1px solid #ebeef5;
}

.sgp-groups {
    width: 200px;
    flex-shrink: 0;
    padding-top: 8px;
    border-right: 1px solid #ebeef5;
    overflow-y: auto;
}

.sgp-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 12px;
    color: #606266;
    cursor: pointer;
}

.sgp-group:hover {
    background: #f5f7fa;
}

.sgp-group.is-active {
    background: #f0f2f5;
    color: #303133;
    font-weight: 600;
}

.sgp-group-tip {
    color: #e6a23c;
    font-size: 11px;
    font-weight: normal;
}

.sgp-values {
    flex: 1;
    padding: 12px;
    overflow-y: auto;
}

.sgp-toolbar {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 10px;
    font-size: 12px;
    color: #606266;
}

.sgp-toolbar-btn {
    cursor: pointer;
}

.sgp-toolbar-btn:hover {
    color: #0089FA;
}

.sgp-value-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px 12px;
}

.sgp-value {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 4px;
    background: #f5f7fa;
    color: #606266;
    font-size: 12px;
    cursor: pointer;
}

.sgp-value:hover {
    background: #ecf5ff;
}

.sgp-value.is-disabled {
    color: #c0c4cc;
    cursor: not-allowed;
}

.sgp-value.is-disabled:hover {
    background: #f5f7fa;
}

.sgp-check {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    border: 1px solid #c0c4cc;
    border-radius: 50%;
    background: #fff;
    box-sizing: border-box;
    transition: all 0.2s;
}

.sgp-value.is-checked .sgp-check {
    border-color: #409eff;
    background: #409eff;
    box-shadow: inset 0 0 0 2px #fff;
}

.sgp-value.is-checked {
    color: #0089FA;
}

/* 多选使用复选框，单选保持圆形单选框 */
.sgp-value.is-multiple .sgp-check {
    border-radius: 2px;
}

.sgp-value.is-multiple.is-checked .sgp-check {
    box-shadow: none;
}

.sgp-value.is-disabled.is-checked {
    color: #c0c4cc;
}

.sgp-value.is-disabled.is-checked .sgp-check {
    border-color: #dcdfe6;
    background: #dcdfe6;
    box-shadow: none;
}

.sgp-check-icon {
    font-size: 10px;
    color: #fff;
}

.sgp-value-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sgp-custom-row {
    display: flex;
    align-items: center;
    gap: 8px;
}

.sgp-custom-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
}

.sgp-empty-tip {
    margin-top: 10px;
    color: #909399;
    font-size: 12px;
}
</style>

<style>
.size-group-picker-popper.el-popover {
    padding: 8px;
}
</style>
