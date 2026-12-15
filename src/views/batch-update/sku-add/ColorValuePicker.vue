<template>
    <!-- 与淘宝后台一致的颜色选择弹窗：左侧色系、右侧色卡；输入框支持关键字搜索与自定义值 -->
    <el-popover v-model:visible="visible" trigger="click" placement="bottom-start" :width="600" :show-arrow="false"
        popper-class="color-value-picker-popper">
        <template #reference>
            <div class="cvp-trigger" :class="{ 'is-focus': visible }">
                <span v-if="selectedOption" class="cvp-swatch" :style="{ background: selectedOption.color }" />
                <input ref="inputRef" v-model="keyword" class="cvp-input" :placeholder="placeholder"
                    @input="handleInput" @keydown.enter.prevent="commitKeyword" @blur="handleBlur" />
                <el-icon class="cvp-arrow">
                    <ArrowDown />
                </el-icon>
            </div>
        </template>
        <div class="cvp-panel" @mousedown="handlePanelMousedown">
            <div v-if="filteredGroups.length" class="cvp-families">
                <div v-for="group in filteredGroups" :key="group.label" class="cvp-family"
                    :class="{ 'is-active': group.label === activeGroup?.label }" @click="activeLabel = group.label">
                    <span class="cvp-swatch" :style="{ background: group.color }" />
                    <span class="cvp-family-text">{{ group.label }}</span>
                </div>
            </div>
            <div v-if="filteredGroups.length" class="cvp-values">
                <div class="cvp-values-title">常用标准颜色</div>
                <div class="cvp-value-grid">
                    <div v-for="opt in activeGroup.options" :key="opt.name" class="cvp-value"
                        :class="{ 'is-selected': opt.name === modelValue }" @mousedown.prevent @click="pick(opt.name)">
                        <span class="cvp-swatch" :style="{ background: opt.color }" />
                        <span class="cvp-value-text" :title="opt.text">{{ opt.text }}</span>
                    </div>
                </div>
            </div>
            <div v-else class="cvp-empty">
                <template v-if="isSearching && allowCustom && keyword">按回车使用自定义颜色「{{ keyword }}」</template>
                <template v-else-if="isSearching && keyword">没有匹配的颜色</template>
                <template v-else>暂无可选颜色</template>
            </div>
            <div v-if="isSearching && allowCustom && keyword && canUseCustom" class="cvp-custom"
                @mousedown.prevent @click="commitKeyword">
                使用自定义颜色「{{ keyword }}」
            </div>
        </div>
    </el-popover>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
    modelValue: { type: String, default: '' },
    // 分组结构：[{ label: 色系名, color: 色系色卡, options: [{ name, text, color }] }]
    groups: { type: Array, default: () => [] },
    // 是否允许输入标准颜色之外的自定义值
    allowCustom: { type: Boolean, default: false },
    placeholder: { type: String, default: '请选择' }
})
const emit = defineEmits(['update:modelValue'])

const visible = ref(false)
const activeLabel = ref('')
const keyword = ref(props.modelValue || '')
// 是否处于输入搜索状态：打开弹窗时展示全部色系，输入后才按关键字过滤
const isSearching = ref(false)
const inputRef = ref(null)
// 点击弹窗内部时不按失焦提交，避免点击色系/色卡被误判为自定义输入
let skipBlurCommit = false
const handlePanelMousedown = () => {
    skipBlurCommit = true
    setTimeout(() => {
        skipBlurCommit = false
    }, 200)
}

const allOptions = computed(() => props.groups.flatMap(group => group.options))
const selectedOption = computed(() => allOptions.value.find(option => option.name === props.modelValue))
// 关键字过滤：按颜色名匹配，不匹配则整组隐藏
const filteredGroups = computed(() => {
    const text = isSearching.value ? keyword.value.trim() : ''
    if (!text) {
        return props.groups
    }
    return props.groups
        .map(group => ({ ...group, options: group.options.filter(option => option.name.includes(text)) }))
        .filter(group => group.options.length)
})
const activeGroup = computed(() => filteredGroups.value.find(group => group.label === activeLabel.value)
    || filteredGroups.value[0])
// 输入内容与已有颜色不完全一致时，才作为自定义值提交
const canUseCustom = computed(() => {
    const text = keyword.value.trim()
    return !!text && !allOptions.value.some(option => option.name === text)
})

// 外部值变化时同步输入框（输入过程中不打断用户）
watch(() => props.modelValue, (val) => {
    if (document.activeElement !== inputRef.value) {
        keyword.value = val || ''
    }
})

// 打开弹窗时定位到当前值所在色系，未选值则停在第一个色系
watch(visible, (val) => {
    if (!val) {
        return
    }
    isSearching.value = false
    const current = props.groups.find(group => group.options.some(option => option.name === props.modelValue))
    activeLabel.value = current?.label || props.groups[0]?.label || ''
})

// 输入时自动切到有匹配结果的色系
const handleInput = () => {
    visible.value = true
    isSearching.value = true
    const first = filteredGroups.value[0]
    if (first && !filteredGroups.value.some(group => group.label === activeLabel.value)) {
        activeLabel.value = first.label
    }
}

const pick = (name) => {
    keyword.value = name
    isSearching.value = false
    emit('update:modelValue', name)
    visible.value = false
}

const commitKeyword = () => {
    const text = keyword.value.trim()
    if (!text) {
        emit('update:modelValue', '')
        return
    }
    // 命中标准颜色按标准值提交，否则在允许自定义时按自定义值提交
    const matched = allOptions.value.find(option => option.name === text)
    if (matched) {
        pick(matched.name)
        return
    }
    if (!props.allowCustom) {
        keyword.value = props.modelValue || ''
        isSearching.value = false
        return
    }
    isSearching.value = false
    emit('update:modelValue', text)
    visible.value = false
}

// 失焦时把已输入内容按自定义值提交，避免用户输入后直接点击别处丢失
const handleBlur = () => {
    if (skipBlurCommit) {
        return
    }
    const text = keyword.value.trim()
    if (!text) {
        if (props.modelValue) {
            emit('update:modelValue', '')
        }
        isSearching.value = false
        return
    }
    if (text === props.modelValue) {
        isSearching.value = false
        return
    }
    if (props.allowCustom) {
        commitKeyword()
        return
    }
    keyword.value = props.modelValue || ''
    isSearching.value = false
}
</script>

<style scoped>
.cvp-trigger {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 220px;
    height: 32px;
    padding: 0 8px;
    box-sizing: border-box;
    border: 1px solid #dcdfe6;
    border-radius: 4px;
    background: #fff;
    cursor: text;
    transition: border-color 0.2s;
}

.cvp-trigger:hover {
    border-color: #c0c4cc;
}

.cvp-trigger.is-focus {
    border-color: #409eff;
}

.cvp-input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: none;
    outline: none;
    background: transparent;
    color: #606266;
    font-size: 14px;
}

.cvp-input::placeholder {
    color: #a8abb2;
}

.cvp-swatch {
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    border-radius: 2px;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.cvp-arrow {
    color: #a8abb2;
    font-size: 12px;
}

.cvp-panel {
    display: flex;
    height: 300px;
    position: relative;
}

.cvp-families {
    width: 130px;
    flex-shrink: 0;
    border-right: 1px solid #ebeef5;
    overflow-y: auto;
}

.cvp-family {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 12px;
    color: #606266;
    font-size: 13px;
    cursor: pointer;
}

.cvp-family:hover {
    background: #f5f7fa;
}

.cvp-family.is-active {
    background: #f0f2f5;
    color: #303133;
}

.cvp-family-text {
    white-space: nowrap;
}

.cvp-values {
    flex: 1;
    padding: 6px 12px;
    overflow-y: auto;
}

.cvp-values-title {
    margin-bottom: 8px;
    color: #909399;
    font-size: 12px;
}

.cvp-value-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 2px 8px;
}

.cvp-value {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: 3px;
    color: #606266;
    font-size: 12px;
    cursor: pointer;
}

.cvp-value:hover {
    background: #f5f7fa;
}

.cvp-value.is-selected {
    background: #ecf5ff;
    color: #0089FA;
}

.cvp-value-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.cvp-empty {
    flex: 1;
    padding: 20px;
    color: #909399;
    font-size: 12px;
    text-align: center;
}

.cvp-custom {
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 8px;
    padding: 8px 10px;
    border-radius: 4px;
    background: #f5f7fa;
    color: #0089FA;
    font-size: 12px;
    cursor: pointer;
    text-align: center;
}

.cvp-custom:hover {
    background: #ecf5ff;
}
</style>

<style>
.color-value-picker-popper.el-popover {
    padding: 6px;
}
</style>
