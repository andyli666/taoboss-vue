<template>
    <FormList ref="formListRef" :withSku="true" :sort="sort" :order="order" :currentPage="currentPage"
        :pageSize="pageSize" @loaded="handleLoaded" />
    <el-table :data="tableData" row-key="id" ref="tableRef" @sort-change="handleSortChange">
        <el-table-column type="index" width="50" label="" :index="indexMethod" />
        <el-table-column type="selection" width="45" class-name="col-check" :reserve-selection="true" />
        <el-table-column min-width="210">
            <template #header>
                <el-button size="small" type="primary" plain @click="batchSave()" :loading="batchSaveLoading">
                    {{ batchSaveLoading ? '保存中' : '批量保存修改' }}
                </el-button>
            </template>
            <template #default="scope">
                <div class="textarea-wrap pic-top">
                    <div>
                        <a :href="getItemWirelessUrl(scope.row.num_iid)" target="_blank">
                            <el-image :src="getPictureThumbUrl(scope.row.pic_url, '60x60')" style="width:60px">
                                <template #error>&nbsp;</template>
                            </el-image>
                        </a>
                    </div>
                    <div class="ml-5 text-gray item-info">
                        <el-row>{{ scope.row.title }}</el-row>
                        <el-row style="word-break: break-all">ID:{{ scope.row.num_iid }}</el-row>
                        <el-row>状态:{{ getApproveStatus(scope.row.approve_status) }}</el-row>
                        <el-row>商家编码:{{ scope.row.outer_id ?? '无' }}</el-row>
                    </div>
                </div>
            </template>
        </el-table-column>
        <el-table-column label="已有SKU" min-width="230">
            <template #default="scope">
                <table v-if="scope.row.skuTable && scope.row.skuTable.rows.length" class="sku-table">
                    <thead>
                        <tr>
                            <th v-for="col in scope.row.skuTable.columns" :key="col">{{ col }}</th>
                            <th>价格</th>
                            <th>库存</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(item, rowIdx) in scope.row.skuTable.rows" :key="rowIdx">
                            <template v-for="(col, colIdx) in scope.row.skuTable.columns" :key="colIdx">
                                <td v-if="item.spans[colIdx]" :rowspan="item.spans[colIdx]"
                                    :class="{ 'edge-b': rowIdx + item.spans[colIdx] === scope.row.skuTable.rows.length }">
                                    {{ item.map[col] || '-' }}
                                </td>
                            </template>
                            <td class="num"
                                :class="{ 'edge-b': rowIdx === scope.row.skuTable.rows.length - 1 }">
                                {{ Number(item.sku.price || 0).toFixed(2) }}
                            </td>
                            <td class="num"
                                :class="{ 'edge-b': rowIdx === scope.row.skuTable.rows.length - 1 }">
                                {{ item.sku.quantity ?? 0 }}
                            </td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="gray-tip">无SKU</div>
            </template>
        </el-table-column>
        <el-table-column label="新增SKU" min-width="230">
            <template #default="scope">
                <div v-if="scope.row.newSkus && scope.row.newSkus.length">
                    <div v-for="(sku, idx) in scope.row.newSkus" :key="idx" class="sku-block">
                        <div class="attr-line">
                            <el-tooltip v-for="(img, imgIdx) in skuValueImages(sku)" :key="imgIdx"
                                :content="img.tip + ' 属性图'" placement="top" :show-after="200">
                                <el-image :src="getPictureThumbUrl(img.url, '40x40')" fit="cover" class="sku-thumb"
                                    :preview-src-list="[img.url]" preview-teleported lazy />
                            </el-tooltip>
                            <span class="sku-new" :title="sku.propertiesName">{{ sku.propertiesName }}</span>
                            <el-button link type="danger" class="ml-5" @click="removeNewSku(scope.row, idx)">删除</el-button>
                        </div>
                        <div v-if="newSkuFieldItems(scope.row, sku).length" class="attr-line gray-tip sku-field-line">
                            <span v-for="item in newSkuFieldItems(scope.row, sku)" :key="item.id" class="sku-field-item">
                                <template v-if="item.image">
                                    {{ item.name }}:
                                    <el-tooltip :content="item.name" placement="top" :show-after="200">
                                        <el-image :src="getPictureThumbUrl(item.image, '40x40')" fit="cover"
                                            class="sku-thumb" :preview-src-list="[item.image]" preview-teleported lazy />
                                    </el-tooltip>
                                </template>
                                <template v-else>{{ item.name }}:{{ item.value }}</template>
                            </span>
                        </div>
                    </div>
                </div>
                <div v-else class="gray-tip">未添加</div>
                <el-tooltip :disabled="canAddSku(scope.row)" placement="top"
                    :content="scope.row.propsMsg || '未读取到该商品的销售属性，请重新读取'">
                    <span>
                        <el-button size="small" plain :disabled="!canAddSku(scope.row) || scope.row.loading"
                            @click="openAddMultiSku(scope.row)">添加SKU</el-button>
                    </span>
                </el-tooltip>
                <el-button v-if="scope.row.propsStatus && scope.row.propsStatus !== 'ok'" link type="primary"
                    size="small" class="ml-5" :loading="scope.row.propsLoading"
                    @click="reloadProps(scope.row)">重新读取</el-button>
            </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
            <template #default="scope">
                <el-text v-if="scope.row.loading" type="info" size="small">保存中</el-text>
                <el-text v-else-if="scope.row.updateStatus == 'success'" type="success" size="small">增加成功</el-text>
                <el-tooltip v-else-if="scope.row.updateStatus == 'fail'"
                    :content="'增加出错：' + (scope.row.failMsg || '')" placement="top" :show-after="200">
                    <el-text type="danger" size="small">增加失败</el-text>
                </el-tooltip>
                <span v-else class="gray-tip">未提交</span>
            </template>
        </el-table-column>
        <el-table-column label="操作" width="185">
            <template #default="scope">
                <el-button size="small" type="success" plain @click="save(scope.row)"
                    :loading="scope.row.loading" :disabled="!(scope.row.newSkus && scope.row.newSkus.length)">
                    {{ scope.row.loading ? '保存中' : '保存修改' }}
                </el-button>
                <el-button size="small" plain @click="showDetails(scope.row.num_iid)">修改记录</el-button>
            </template>
        </el-table-column>
    </el-table>
    <div class="gray-tip table-tip">提示：新增SKU的销售属性值按每个商品的销售属性动态读取，不同商品可选的属性值可能不同；添加后需点击「保存修改」或勾选后点击「批量保存修改」才会保存。</div>
    <el-pagination @current-change="handleCurrentChange" @size-change="handleSizeChange"
        :current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[10, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper" :total="total">
    </el-pagination>
    <SkuAddListDetail ref="detailRef" :numIid="detailNumIid" @recovered="handleRecovered" />
    <SkuAddSkuMultiDialog ref="skuMultiDialogRef" :saleProps="editingRow ? editingRow.saleProps : []"
        :dependFields="editingRow ? editingRow.dependFields : []"
        :skuFields="editingRow ? editingRow.skuFields : []"
        :existingKeys="editingExistingKeys" @confirm="handleSkuMultiConfirm" />
</template>
<script setup>
import { computed, ref, useTemplateRef } from 'vue'
import FormList from '../FormList.vue'
import SkuAddListDetail from './SkuAddListDetail.vue'
import SkuAddSkuMultiDialog from './SkuAddSkuMultiDialog.vue'
import { getItemWirelessUrl, getApproveStatus, getPictureThumbUrl } from '@/utils/index'
import request from '@/utils/request'
import { useIndexMethod } from '@/composables/useIndexMethod'
import {
    parsePropertiesText, comboKey, DEFAULT_SKU_FIELDS,
    normalizeSkuFields, normalizeDependFields, resolveSkuField
} from './skuAddSchema'

defineProps({
    quotaStatus: Object
})
const emit = defineEmits(['refreshQuota'])

// 排序
const sort = ref('')
const order = ref('')
const handleSortChange = (column) => {
    sort.value = column.prop
    order.value = column.order === 'ascending' ? 'asc' : 'desc'
}

// 分页
const currentPage = ref(1)
const pageSize = ref(10)
const total = ref(0)
const handleCurrentChange = (val) => {
    currentPage.value = val
}
const handleSizeChange = (val) => {
    pageSize.value = val
}

// SKU 字段兜底：行数据未经 handleLoaded 处理时（如跨页保留的旧选择项）补齐
const ensureSkuProps = (sku) => {
    if (!Array.isArray(sku.propLines)) {
        sku.propLines = parsePropertiesText(sku.properties_name || '')
    }
    return sku.propLines
}

// 新增SKU参数展示值：按字段控件类型格式化（数值按精度、选项取文案、图片不展示原始URL）
const formatSkuFieldValue = (field, value) => {
    if (field.control === 'image') {
        return '已设置'
    }
    if (field.control === 'select' || field.control === 'radio') {
        const option = (field.options || []).find(opt => String(opt.value) === String(value))
        return option ? option.label : String(value)
    }
    if (field.control === 'number') {
        const precision = field.rules?.precision
        if (precision !== null && precision !== undefined && Number.isFinite(Number(value))) {
            return Number(value).toFixed(precision)
        }
        return String(value)
    }
    return String(value)
}

// 新增SKU的销售属性图：选中的属性值带图时内联展示缩略图
const skuValueImages = (sku) => (sku?.values || [])
    .filter(item => item && item.img)
    .map(item => ({ url: item.img, tip: item.propName + ':' + item.propValue }))

// 新增SKU参数项：按后端返回的 skuFields 动态生成，依赖条件不满足或选填为空的字段不展示
const newSkuFieldItems = (row, sku) => {
    const context = {}
    normalizeDependFields(row.dependFields || []).forEach(dep => {
        context[dep.id] = dep.value
    })
    const fields = row.skuFields?.length ? row.skuFields : DEFAULT_SKU_FIELDS
    return fields
        .map(field => resolveSkuField(field, context))
        .filter(field => field.visible !== false)
        .map(field => {
            const raw = sku.fields && Object.prototype.hasOwnProperty.call(sku.fields, field.id)
                ? sku.fields[field.id]
                : (field.legacyKey ? sku[field.legacyKey] : sku[field.id])
            const empty = raw === null || raw === undefined || raw === ''
            if (empty && !field.required) {
                return null
            }
            return {
                id: field.id,
                name: field.name,
                value: empty ? '-' : formatSkuFieldValue(field, raw),
                // 图片类字段（如SKU搜索主图）保留图片地址，列表内联展示缩略图
                image: !empty && field.control === 'image' ? String(raw) : ''
            }
        })
        .filter(Boolean)
}

// 已有SKU按表格整理：列为销售属性名并集 + 价格/库存；属性值相同的相邻行记录合并行数（rowspan）
const buildSkuTable = (skus = []) => {
    const columns = []
    const rows = skus.map(sku => {
        const map = {}
        ensureSkuProps(sku).forEach(prop => {
            map[prop.propName] = prop.propValue
            if (columns.indexOf(prop.propName) === -1) {
                columns.push(prop.propName)
            }
        })
        return { sku, map, spans: [] }
    })
    // 按属性值排序，保证相同属性值的行相邻，才能合并单元格
    rows.sort((a, b) => {
        for (const col of columns) {
            const diff = String(a.map[col] ?? '').localeCompare(String(b.map[col] ?? ''), 'zh')
            if (diff !== 0) return diff
        }
        return 0
    })
    // 同一属性列内，只有前缀属性（前面的列）都相同的连续行才合并，避免跨父分组误合并
    const sameGroup = (a, b, colIdx) => columns
        .slice(0, colIdx + 1)
        .every(col => String(a.map[col] ?? '') === String(b.map[col] ?? ''))
    columns.forEach((col, colIdx) => {
        let start = 0
        while (start < rows.length) {
            let end = start + 1
            while (end < rows.length && sameGroup(rows[start], rows[end], colIdx)) end++
            rows[start].spans[colIdx] = end - start
            for (let i = start + 1; i < end; i++) {
                rows[i].spans[colIdx] = 0
            }
            start = end
        }
    })
    return { columns, rows }
}

// 数据查询完成
const tableData = ref([])
const handleLoaded = (data, totalNum) => {
    // 列表修改不需要展开子行，清除 children 避免 el-table 自动渲染树形结构
    data.forEach(item => {
        delete item.children
        item.newSkus = []
        item.updateStatus = ''
        item.failMsg = null
        item.loading = false
        item.saleProps = []
        item.dependFields = []
        item.skuFields = []
        item.propsStatus = ''
        item.propsMsg = ''
        item.propsLoading = false
        ;(item.skus || []).forEach(sku => {
            sku.propLines = parsePropertiesText(sku.properties_name || '')
        })
        item.skuTable = buildSkuTable(item.skus || [])
    })
    tableData.value = data
    total.value = totalNum
    loadItemProps(tableData.value)
}

// 按商品读取销售属性（不同商品结构可能不同，不能复用同一套销售属性）
const loadItemProps = (rows) => {
    const numIids = rows.map(item => item.num_iid).filter(Boolean)
    if (!numIids.length) return
    rows.forEach(item => {
        item.propsLoading = true
    })
    request.post('/api/v1/batch-update-sku-add/get-sku-props', { numIids }).then(response => {
        if (response.data.code !== 0) {
            rows.forEach(item => {
                item.propsLoading = false
                item.propsStatus = 'read_failed'
            })
            return
        }
        const infoMap = {}
        ;(response.data.data.rows || []).forEach(item => {
            infoMap[String(item.numIid)] = item
        })
        rows.forEach(item => {
            const info = infoMap[String(item.num_iid)]
            item.propsLoading = false
            if (!info) {
                item.propsStatus = 'read_failed'
                item.propsMsg = '未读取到该商品的销售属性'
                return
            }
            item.propsStatus = info.status || 'ok'
            item.propsMsg = info.msg || ''
            item.saleProps = info.saleProps || []
            item.dependFields = info.dependFields || []
            item.skuFields = normalizeSkuFields(info.skuFields || [])
        })
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹
        rows.forEach(item => {
            item.propsLoading = false
            item.propsStatus = 'read_failed'
        })
    })
}

// 重新读取单个商品的销售属性
const reloadProps = (row) => {
    if (row.propsLoading) return
    row.propsLoading = true
    request.post('/api/v1/batch-update-sku-add/get-sku-props', { numIids: [row.num_iid] }).then(response => {
        row.propsLoading = false
        if (response.data.code !== 0) {
            ElMessage.error(response.data.msg || '重新读取销售属性失败')
            return
        }
        const info = (response.data.data.rows || [])[0]
        if (!info) {
            ElMessage.warning('未重新读取到该商品的销售属性')
            return
        }
        row.propsStatus = info.status || 'ok'
        row.propsMsg = info.msg || ''
        row.saleProps = info.saleProps || []
        row.dependFields = info.dependFields || []
        row.skuFields = normalizeSkuFields(info.skuFields || [])
        if (row.propsStatus === 'ok' && row.saleProps.length) {
            ElMessage.success('销售属性已重新读取')
        } else {
            ElMessage.warning(info.msg || '仍未读取到该商品的销售属性')
        }
    }).catch(() => {
        row.propsLoading = false
    })
}

// 分页 index 递增
const indexMethod = (index) => {
    const { newIndex } = useIndexMethod(index, currentPage, pageSize)
    return newIndex.value
}

// 新增SKU弹窗
const editingRow = ref(null)

const canAddSku = (row) => row.propsStatus === 'ok' && (row.saleProps || []).length > 0

// 已存在的销售规格组合（已有SKU + 本行已添加），传给弹窗做重复校验
const editingExistingKeys = computed(() => {
    const row = editingRow.value
    if (!row) return []
    const keys = (row.skus || []).map(sku => comboKey(parsePropertiesText(sku.properties_name || '')))
    ;(row.newSkus || []).forEach(sku => keys.push(comboKey(sku.values)))
    return keys
})

const skuMultiDialogRef = useTemplateRef('skuMultiDialogRef')

const openAddMultiSku = (row) => {
    editingRow.value = row
    skuMultiDialogRef.value.dialogVisible = true
}

const handleSkuMultiConfirm = (skus) => {
    const row = editingRow.value
    if (!row) return
    row.newSkus.push(...skus)
    row.updateStatus = ''
    row.failMsg = null
    editingRow.value = null
}

const removeNewSku = (row, index) => {
    row.newSkus.splice(index, 1)
    row.updateStatus = ''
    row.failMsg = null
}

// 选择项可能来自之前的页码（reserve-selection 会保留），优先取当前表格里的同一行对象
const resolveLiveRow = (row) => {
    const live = tableData.value.find(item => String(item.num_iid) === String(row.num_iid))
    return live || row
}

// 提交给后端的SKU：只传属性名+值名，pid/vid 由后端按商品最新 schema 解析
// fields 为销售规格参数（含SKU搜索主图等非旧字段名参数），需一并提交
const buildSaveSku = (sku) => ({
    values: sku.values,
    fields: sku.fields || {},
    price: sku.price,
    quantity: sku.quantity,
    outerId: sku.outerId,
    barcode: sku.barcode,
    skuQuality: sku.skuQuality,
    skuTitle: sku.skuTitle,
    deliveryTime: sku.deliveryTime
})

// 保存成功后把新增SKU合并进已有SKU列表，便于继续追加
const mergeSavedSkus = (row) => {
    (row.newSkus || []).forEach(sku => {
        row.skus.push({
            sku_id: '',
            properties_name: sku.propertiesName,
            price: sku.price,
            quantity: sku.quantity,
            propLines: (sku.values || []).map(value => ({ propName: value.propName, propValue: value.propValue }))
        })
    })
    row.newSkus = []
    row.skuTable = buildSkuTable(row.skus)
    row.updateStatus = 'success'
    row.failMsg = null
}

// 保存修改
const save = (row) => {
    const liveRow = resolveLiveRow(row)
    if (!liveRow.newSkus || !liveRow.newSkus.length) {
        ElMessage.error('请先添加要新增的SKU')
        return
    }
    if (liveRow.loading) return
    liveRow.loading = true
    request.post('/api/v1/batch-update-sku-add/save-list-detail', {
        numIid: liveRow.num_iid,
        skus: liveRow.newSkus.map(buildSaveSku)
    }).then(response => {
        liveRow.loading = false
        const d = response.data
        if (d.code === 0 && d.data?.status !== 'fail') {
            mergeSavedSkus(liveRow)
            ElMessage.success('保存成功')
            emit('refreshQuota')
        } else {
            liveRow.updateStatus = 'fail'
            liveRow.failMsg = d.data?.failMsg || d.msg || '保存失败'
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹，只复位 loading
        liveRow.loading = false
    })
}

// 批量保存修改
const tableRef = useTemplateRef('tableRef')
const formListRef = useTemplateRef('formListRef')
const batchSaveLoading = ref(false)
const batchSave = () => {
    const selectionRows = tableRef.value.getSelectionRows()
    if (!selectionRows.length) {
        ElMessage.error('请选择需要修改的商品')
        return
    }
    const reqRows = []
    let unchangedCount = 0
    selectionRows.forEach(row => {
        const liveRow = resolveLiveRow(row)
        if (!liveRow.newSkus || !liveRow.newSkus.length) {
            unchangedCount++
            return
        }
        reqRows.push({ numIid: liveRow.num_iid, skus: liveRow.newSkus.map(buildSaveSku) })
    })
    if (!reqRows.length) {
        ElMessage.error(unchangedCount > 1 ? '所选商品均未添加SKU，无需修改' : '请先添加要新增的SKU')
        return
    }
    const skuCount = reqRows.reduce((sum, row) => sum + row.skus.length, 0)
    ElMessageBox.confirm(
        '即将为<span class="h-b">' + reqRows.length + '</span>个商品新增<span class="h-b">' + skuCount + '</span>个SKU，确定保存修改？',
        '提示',
        {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'info',
            dangerouslyUseHTMLString: true
        }
    ).then(() => {
        doBatchSave(reqRows)
    }).catch(() => { })
}
const doBatchSave = (reqRows) => {
    batchSaveLoading.value = true
    request.post('/api/v1/batch-update-sku-add/batch-save-list', {
        rows: reqRows
    }).then(response => {
        batchSaveLoading.value = false
        const d = response.data
        if (d.code === 0) {
            const data = d.data || {}
            const success = data.success ?? reqRows.length
            const fail = data.fail || 0
            ElMessageBox.alert(
                '成功为<span class="h-b">' + success + '</span>个商品新增SKU' + (fail > 0 ? '，出错<span class="h-b">' + fail + '</span>个商品' : ''),
                '提示',
                {
                    dangerouslyUseHTMLString: true,
                }
            )
            if (fail === 0) {
                tableRef.value.clearSelection()
            }
            formListRef.value.getItems()
            emit('refreshQuota')
        } else {
            ElMessage.error(d.msg || '批量保存失败')
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹，只复位 loading
        batchSaveLoading.value = false
    })
}

// 显示修改记录
const detailNumIid = ref()
const detailRef = useTemplateRef('detailRef')
const showDetails = (numIid) => {
    detailNumIid.value = numIid
    detailRef.value.dialogVisible = true
    detailRef.value.dialogTitle = '增加记录 | 商品ID：' + numIid
}

// 恢复后重新加载列表
const handleRecovered = () => {
    formListRef.value.getItems()
}
</script>
<style scoped>
.el-pagination {
    margin-top: 15px;
}

.textarea-wrap {
    display: flex;
    align-items: center;
}

/* 图片容器行高归零，避免行内基线留白把图片往下推，保证图片顶部与标题顶部齐平 */
.textarea-wrap.pic-top {
    align-items: flex-start;
}

.textarea-wrap.pic-top>div:first-child {
    line-height: 0;
    flex-shrink: 0;
}

.item-info {
    font-size: 12px;
    line-height: 1.3;
}

.item-info>.el-row:first-child {
    margin-top: -1px;
}

.item-info>.el-row {
    margin-bottom: 6px;
}

/* 勾选列压内边距：45px 宽下 checkbox 完整显示 */
:deep(.col-check .cell) {
    padding: 0 2px;
}

.attr-line {
    display: flex;
    align-items: center;
    min-height: 28px;
    font-size: 12px;
    line-height: 1.6;
}

.sku-field-line {
    flex-wrap: wrap;
    gap: 0 8px;
}

.sku-block+.sku-block {
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px dashed #ebeef5;
}

/* 已有SKU表格：属性值相同的单元格通过 rowspan 合并 */
.sku-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    line-height: 1.5;
    color: #606266;
}

.sku-table th,
.sku-table td {
    /* 只保留水平边框，去掉垂直边框 */
    border-top: 1px dashed #ebeef5;
    border-bottom: 1px dashed #ebeef5;
    padding: 4px 6px;
    text-align: left;
    vertical-align: middle;
    word-break: break-all;
}

.sku-table th {
    /* background: #f5f7fa; */
    color: #909399;
    font-weight: normal;
    white-space: nowrap;
}

/* 去掉表格外边框，仅保留内部水平分隔线 */
.sku-table thead th {
    border-top: none;
}

.sku-table .edge-b {
    border-bottom: none;
}

.sku-table td.num {
    text-align: right;
    white-space: nowrap;
}

.sku-new {
    color: #FF9900;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* 销售属性图 / SKU搜索主图：列表内联缩略图 */
.sku-thumb {
    width: 24px;
    height: 24px;
    margin-right: 4px;
    border: 1px solid #ebeef5;
    border-radius: 3px;
    flex-shrink: 0;
}

.sku-field-item {
    display: inline-flex;
    align-items: center;
}

.sku-field-item .sku-thumb {
    margin-right: 0;
}

.table-tip {
    margin-top: 10px;
}

.gray-tip {
    color: #909399;
    font-size: 12px;
}

.ml-5 {
    margin-left: 5px;
}

.h-b {
    font-weight: bold;
    color: #409EFF;
}

.text-gray {
    color: #909399;
}
</style>
