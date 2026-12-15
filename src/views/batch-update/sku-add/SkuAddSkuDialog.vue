<template>
    <el-dialog v-model="dialogVisible" title="新增SKU" width="640" @opened="handleOpened">
        <el-empty v-if="!saleProps || !saleProps.length" description="未读取到该商品的销售属性，请重新读取后再试"
            :image-size="60" />
        <el-form v-else :model="form" label-width="110px">
            <el-form-item v-for="prop in saleProps" :key="prop.pid || prop.name" :label="prop.name" required>
                <el-select v-model="form.values[prop.name]" filterable clearable style="width:100%"
                    :placeholder="'请选择' + prop.name">
                    <el-option v-for="opt in propOptions(prop)" :key="opt.name" :value="opt.name" :label="opt.name" />
                </el-select>
                <div v-if="!propOptions(prop).length" class="gray-tip">该销售属性暂无可用属性值</div>
            </el-form-item>
            <el-form-item label="价格(元)" required>
                <el-input-number v-model="form.price" :min="0.01" :max="9999999.99" :precision="2"
                    controls-position="right" style="width:180px" />
                <span class="field-tip">必填，最多两位小数</span>
            </el-form-item>
            <el-form-item label="库存(件)" required>
                <el-input-number v-model="form.quantity" :min="0" :max="999999999" :precision="0"
                    controls-position="right" style="width:180px" />
                <span class="field-tip">必填，不小于0的整数</span>
            </el-form-item>
            <el-form-item label="商家编码">
                <el-input v-model="form.outerId" clearable placeholder="选填，最多64字节" style="width:320px" />
            </el-form-item>
            <el-form-item label="商品条形码">
                <el-input v-model="form.barcode" clearable placeholder="选填，最多32字节" style="width:320px" />
            </el-form-item>
            <el-form-item label="SKU分类">
                <el-select v-model="form.skuQuality" style="width:220px">
                    <el-option v-for="opt in SKU_QUALITY_OPTIONS" :key="opt.value" :value="opt.value"
                        :label="opt.label" />
                </el-select>
            </el-form-item>
            <el-form-item label="SKU搜索标题">
                <el-input v-model="form.skuTitle" clearable maxlength="30" show-word-limit
                    placeholder="选填，20~30个字符" style="width:360px" />
            </el-form-item>
            <el-form-item label="发货时间">
                <el-select v-model="form.deliveryTime" clearable placeholder="选填" style="width:180px">
                    <el-option v-for="day in DELIVERY_TIME_OPTIONS" :key="day" :value="day" :label="day + '天'" />
                </el-select>
            </el-form-item>
        </el-form>
        <template #footer>
            <el-button @click="dialogVisible = false">取消</el-button>
            <el-button type="primary" :disabled="!saleProps || !saleProps.length" @click="confirm">确定</el-button>
        </template>
    </el-dialog>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { validateSkuForm, comboText, comboKey, SKU_QUALITY_OPTIONS, DELIVERY_TIME_OPTIONS } from './skuAddSchema'

const props = defineProps({
    // 该商品的销售属性定义（来自 get-sku-props）
    saleProps: { type: Array, default: () => [] },
    // 已存在的销售规格组合键（已有SKU + 本行已添加的SKU），用于重复校验
    existingKeys: { type: Array, default: () => [] }
})
const emit = defineEmits(['confirm'])

const dialogVisible = ref(false)
defineExpose({
    dialogVisible
})

const form = reactive({
    values: {},
    price: null,
    quantity: null,
    outerId: '',
    barcode: '',
    skuQuality: 'mainSku',
    skuTitle: '',
    deliveryTime: ''
})

// 兼容后端直接给 options 或按尺码分组给 groups 两种返回
const propOptions = (prop) => {
    if (prop.options && prop.options.length) {
        return prop.options
    }
    return (prop.groups || []).flatMap(group => group.options || [])
}

const resetForm = () => {
    Object.keys(form.values).forEach(key => delete form.values[key])
    form.price = null
    form.quantity = null
    form.outerId = ''
    form.barcode = ''
    form.skuQuality = 'mainSku'
    form.skuTitle = ''
    form.deliveryTime = ''
}

watch(dialogVisible, (visible) => {
    if (visible) {
        resetForm()
    }
})

const handleOpened = () => {
    resetForm()
}

const confirm = () => {
    const values = []
    for (const prop of props.saleProps || []) {
        const value = form.values[prop.name]
        if (!value) {
            ElMessage.error('请选择' + prop.name)
            return
        }
        values.push({ propName: prop.name, propValue: value })
    }
    if (props.existingKeys.includes(comboKey(values))) {
        ElMessage.error('销售规格「' + comboText(values) + '」已存在')
        return
    }
    const check = validateSkuForm(form)
    if (!check.ok) {
        ElMessage.error(check.msg)
        return
    }
    emit('confirm', {
        values,
        propertiesName: comboText(values),
        price: Number(form.price).toFixed(2),
        quantity: Number(form.quantity),
        outerId: form.outerId,
        barcode: form.barcode,
        skuQuality: form.skuQuality,
        skuTitle: form.skuTitle,
        deliveryTime: form.deliveryTime
    })
    dialogVisible.value = false
}
</script>

<style scoped>
.gray-tip {
    color: #909399;
    font-size: 12px;
}

.field-tip {
    margin-left: 10px;
    color: #909399;
    font-size: 12px;
}
</style>
