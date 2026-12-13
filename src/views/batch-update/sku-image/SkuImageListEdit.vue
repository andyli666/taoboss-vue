<template>
    <FormList ref="formListRef" :withSku="true" :sort="sort" :order="order" :currentPage="currentPage"
        :pageSize="pageSize" @loaded="handleLoaded" />
    <el-table :data="tableData" row-key="id" ref="tableRef" @sort-change="handleSortChange">
        <el-table-column type="index" width="50" label="" :index="indexMethod" />
        <el-table-column type="selection" width="45" class-name="col-check" :reserve-selection="true" />
        <el-table-column width="250">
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
        <el-table-column label="SKU属性" min-width="250">
            <template #default="scope">
                <div v-if="scope.row.skus && scope.row.skus.length">
                    <template v-for="(sku, skuIdx) in scope.row.skus" :key="skuIdx">
                        <div v-for="(prop, propIdx) in ensureSkuProps(sku)" :key="propIdx" class="attr-line">
                            {{ prop.propName }}:{{ prop.propValue }}
                        </div>
                    </template>
                </div>
                <div v-else class="gray-tip">无SKU</div>
            </template>
        </el-table-column>
        <el-table-column label="原SKU图片" min-width="100">
            <template #default="scope">
                <div v-if="scope.row.skus && scope.row.skus.length">
                    <div v-for="(sku, skuIdx) in scope.row.skus" :key="skuIdx" class="attr-line">
                        <el-image v-if="sku.originalImage" :src="getPictureThumbUrl(sku.originalImage, '60x60')"
                            fit="cover" class="sku-pic" :preview-src-list="[sku.originalImage]" preview-teleported lazy />
                        <!-- 原图为空：no_image 未设置（可恢复为无图状态）/ read_failed 可重新读取 / parse_failed 解析异常 -->
                        <template v-else>
                            <el-tooltip :content="sku.originalMsg || originalStatusTip(sku.originalStatus)" placement="top"
                                :show-after="200">
                                <span class="gray-tip">{{ originalStatusText(sku.originalStatus) }}</span>
                            </el-tooltip>
                            <el-button v-if="sku.originalStatus === 'read_failed'" link type="primary" size="small"
                                class="ml-5" :loading="reloadingNumIid === String(scope.row.num_iid)"
                                @click="reloadSkuImages(scope.row)">重新读取</el-button>
                        </template>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="修改后SKU图片" min-width="150">
            <template #default="scope">
                <div v-if="scope.row.skus && scope.row.skus.length">
                    <div v-for="(sku, skuIdx) in scope.row.skus" :key="skuIdx" class="attr-line">
                        <template v-if="sku.newImage">
                            <el-image :src="getPictureThumbUrl(sku.newImage, '60x60')" fit="cover" class="sku-pic"
                                :preview-src-list="[sku.newImage]" preview-teleported lazy />
                            <el-button link type="danger" class="ml-5" @click="sku.newImage = ''">清除</el-button>
                        </template>
                        <!-- 仅在按钮不可点（未匹配到颜色分类）时用 tooltip 说明原因 -->
                        <el-tooltip v-else :disabled="canEditSkuImage(sku)" placement="top"
                            :content="sku.originalMsg || '该SKU未匹配到颜色分类，无法修改SKU图片'">
                            <span>
                                <el-button size="small" plain :disabled="!canEditSkuImage(sku)"
                                    @click="openPictureSpace(sku)">选择图片</el-button>
                            </span>
                        </el-tooltip>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
            <template #default="scope">
                <div v-if="scope.row.skus && scope.row.skus.length">
                    <div v-for="(sku, skuIdx) in scope.row.skus" :key="skuIdx" class="attr-line">
                        <el-text v-if="sku.updateStatus == 'success'" type="success" size="small">修改成功</el-text>
                        <el-tooltip v-else-if="sku.updateStatus == 'fail'"
                            :content="'修改出错：' + (sku.failMsg || '')" placement="top" :show-after="200">
                            <el-text type="danger" size="small">修改失败</el-text>
                        </el-tooltip>
                        <span v-else class="gray-tip">未修改</span>
                    </div>
                </div>
                <div v-else class="gray-tip">-</div>
            </template>
        </el-table-column>
        <el-table-column label="操作" width="185">
            <template #default="scope">
                <el-button size="small" type="success" plain @click="save(scope.row)"
                    :loading="scope.row.loading" :disabled="!(scope.row.skus && scope.row.skus.length)">
                    {{ scope.row.loading ? '保存中' : '保存修改' }}
                </el-button>
                <el-button size="small" plain @click="showDetails(scope.row.num_iid)">修改记录</el-button>
            </template>
        </el-table-column>
    </el-table>
    <!-- <div class="gray-tip table-tip">提示：图片挂在颜色分类上，同一颜色的多个SKU会一起换图。</div> -->
    <el-pagination @current-change="handleCurrentChange" @size-change="handleSizeChange"
        :current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[10, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper" :total="total">
    </el-pagination>
    <SkuImageListDetail ref="detailRef" :numIid="detailNumIid" @recovered="handleRecovered" />
    <PictureSpace ref="pictureSpaceRef" @get-selection-picture="handlePictureSelected" />
</template>
<script setup>
import { ref, useTemplateRef } from 'vue'
import FormList from '../FormList.vue'
import SkuImageListDetail from './SkuImageListDetail.vue'
import PictureSpace from '@/components/PictureSpace.vue'
import { getItemWirelessUrl, getApproveStatus, getPictureThumbUrl } from '@/utils/index'
import request from '@/utils/request'
import { useIndexMethod } from '@/composables/useIndexMethod'

const props = defineProps({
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

// 解析 properties_name（pid:vid:规格名:规格值;...）为逐行规格展示
const parseSkuProps = (propertiesName) => {
    if (!propertiesName) return []
    return propertiesName.split(';').map(seg => {
        const parts = seg.split(':')
        if (parts.length < 4) return null
        return {
            propName: parts[2],
            propValue: parts.slice(3).join(':')
        }
    }).filter(Boolean)
}

// 原SKU图片由 get-sku-images 实时获取（列表接口不返回SKU图片）
// 后端返回的 images key 就是颜色分类的 pid:vid，用 SKU 属性里能命中 images 的那一段作为 properties
const matchColorProperties = (propertiesName, images) => {
    const segs = (propertiesName || '').split(';')
    for (const seg of segs) {
        const parts = seg.split(':')
        if (parts.length < 2) continue
        const key = parts[0] + ':' + parts[1]
        if (images && images[key]) return key
    }
    return ''
}

// 原图为空时的状态展示（商品级 status：ok / no_image / read_failed / parse_failed）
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
}[status] || '未获取到颜色分类原图，修改后无法恢复')

// 原图为空且非 no_image（读取/解析失败）才无法恢复
const isUnrecoverableSku = (sku) => !sku.originalImage && sku.originalStatus !== 'no_image'

// 拿到颜色属性即可选图修改
const canEditSkuImage = (sku) => !!sku.colorProperties

// 把 get-sku-images 的返回落到商品行的 SKU 上（status 为商品级，propMsgs 为单个颜色值的原因）
const applySkuImages = (item, info) => {
    if (!info) return
    const images = (info && info.images) || {}
    const propMsgs = (info && info.propMsgs) || {}
    const status = (info && info.status) || ''
    const skipMsg = (info && info.skipMsg) || ''
    ;(item.skus || []).forEach(sku => {
        // 未设置图片的颜色值只出现在 propMsgs 里，同样要能命中颜色属性
        sku.colorProperties = matchColorProperties(sku.properties_name, images)
            || matchColorProperties(sku.properties_name, propMsgs)
        sku.originalImage = (sku.colorProperties && images[sku.colorProperties]) || ''
        if (sku.originalImage) {
            sku.originalStatus = 'ok'
        } else if (status === 'read_failed' || status === 'parse_failed') {
            sku.originalStatus = status
        } else {
            sku.originalStatus = 'no_image'
        }
        sku.originalMsg = (sku.colorProperties && propMsgs[sku.colorProperties]) || skipMsg
    })
}

// 单次最多查询 100 个商品，超出后端会静默截断，这里按页大小分批即可
const loadSkuImages = (rows) => {
    const numIids = rows.map(item => item.num_iid).filter(Boolean)
    if (!numIids.length) return
    request.post('/api/v1/batch-update-sku-image/get-sku-images', { numIids }).then(response => {
        if (response.data.code !== 0) return
        const infoMap = {}
        ;(response.data.data.rows || []).forEach(item => {
            infoMap[String(item.numIid)] = item
        })
        rows.forEach(item => applySkuImages(item, infoMap[String(item.num_iid)]))
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹
    })
}

// 读取失败可重新读取原图（只重拉该商品的颜色分类图片）
const reloadingNumIid = ref('')
const reloadSkuImages = (row) => {
    if (reloadingNumIid.value) return
    reloadingNumIid.value = String(row.num_iid)
    request.post('/api/v1/batch-update-sku-image/get-sku-images', { numIids: [row.num_iid] }).then(response => {
        if (response.data.code !== 0) {
            ElMessage.error(response.data.msg || '重新读取原图失败')
            return
        }
        const info = (response.data.data.rows || [])[0]
        if (!info) {
            ElMessage.warning('未重新读取到该商品')
            return
        }
        applySkuImages(row, info)
        if ((row.skus || []).some(sku => sku.originalStatus === 'read_failed')) {
            ElMessage.warning('原图仍未读取到，请稍后重试')
        } else {
            ElMessage.success('原图已重新读取')
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹
    }).finally(() => {
        reloadingNumIid.value = ''
    })
}

// SKU 字段兜底：行数据未经 handleLoaded 处理时（如跨页保留的旧选择项）补齐
const ensureSkuProps = (sku) => {
    if (!Array.isArray(sku.propLines)) {
        sku.propLines = parseSkuProps(sku.properties_name || '')
    }
    return sku.propLines
}

// 数据查询完成
const tableData = ref([])
const handleLoaded = (data, totalNum) => {
    // 列表修改不需要展开子行，清除 children 避免 el-table 自动渲染树形结构
    data.forEach(item => {
        delete item.children
        if (item.skus && item.skus.length) {
            item.skus.forEach(sku => {
                sku.propLines = parseSkuProps(sku.properties_name || '')
                sku.colorProperties = ''
                sku.originalImage = ''
                sku.originalStatus = ''
                sku.originalMsg = ''
                sku.newImage = ''
                sku.updateStatus = ''
                sku.failMsg = null
            })
        }
    })
    tableData.value = data
    total.value = totalNum
    // 必须传 tableData.value（响应式代理）：直接改原始对象不会触发重渲染，原图列会一直是空
    loadSkuImages(tableData.value)
}

// 分页 index 递增
const indexMethod = (index) => {
    const { newIndex } = useIndexMethod(index, currentPage, pageSize)
    return newIndex.value
}

// 取 SKU 中发生变化的图片；同一颜色分类只提交一次（同色 SKU 共用一张图）
// 原图为空（未设置/读取失败/解析失败）仍可修改，其中未设置的落库后可恢复为无图状态
const getChangedSkus = (row) => {
    const seen = new Set()
    return (row.skus || []).filter(sku => {
        if (!sku.newImage || !sku.colorProperties) return false
        if (sku.newImage === sku.originalImage) return false
        if (seen.has(sku.colorProperties)) return false
        seen.add(sku.colorProperties)
        return true
    })
}

// 只有颜色属性缺失的SKU不能提交
const getBlockedSku = (row) => (row.skus || []).find(sku => sku.newImage && !sku.colorProperties)
const blockedMsg = (sku) => (sku && sku.originalMsg) || '该SKU未匹配到颜色分类，无法修改SKU图片'

// 选择项可能来自之前的页码（reserve-selection 会保留），优先取当前表格里的同一行对象
const resolveLiveRow = (row) => {
    const live = tableData.value.find(item => String(item.num_iid) === String(row.num_iid))
    return live || row
}

// 构造单行请求数据（properties 为颜色分类的 pid:vid，originalValue 用于恢复，务必传）
const buildSkuRequest = (row, sku) => ({
    numIid: row.num_iid,
    skuId: sku.sku_id,
    properties: sku.colorProperties,
    originalValue: sku.originalImage,
    newValue: sku.newImage
})

// 保存修改
const save = (row) => {
    const liveRow = resolveLiveRow(row)
    if (!liveRow.skus || !liveRow.skus.length) {
        ElMessage.error('该商品没有可修改的SKU')
        return
    }
    const blocked = getBlockedSku(liveRow)
    if (blocked) {
        ElMessage.error(blockedMsg(blocked))
        return
    }
    const changed = getChangedSkus(liveRow)
    if (!changed.length) {
        ElMessage.error('SKU图片未发生变化，无需修改')
        return
    }
    // 仅原图读取/解析失败的 SKU 无法一键恢复（原图为未设置时可恢复为无图状态）
    const unrecoverable = changed.some(isUnrecoverableSku)
    ElMessageBox.confirm(
        unrecoverable ? '该SKU原图未获取到，修改后无法一键恢复，确定修改？' : '确定修改SKU图片？',
        '提示',
        {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'info'
        }
    ).then(() => {
        doSave(liveRow, changed)
    }).catch(() => { })
}
const doSave = async (row, changed) => {
    row.loading = true
    let failCount = 0
    try {
        for (const sku of changed) {
            const response = await request.post('/api/v1/batch-update-sku-image/save-list-detail', buildSkuRequest(row, sku))
            const d = response.data
            if (d.code === 0 && d.data?.status !== 'fail') {
                // 同颜色分类的 SKU 共用一张图，保存成功后整组一起同步
                ;(row.skus || []).forEach(item => {
                    if (item.colorProperties && item.colorProperties === sku.colorProperties) {
                        item.originalImage = sku.newImage
                        item.originalStatus = 'ok'
                        item.originalMsg = ''
                        item.newImage = ''
                        item.updateStatus = 'success'
                        item.failMsg = null
                    }
                })
            } else {
                failCount++
                sku.updateStatus = 'fail'
                sku.failMsg = d.data?.failMsg || d.msg || '保存失败'
            }
        }
        row.loading = false
        if (failCount === 0) {
            ElMessage.success('保存成功')
            emit('refreshQuota')
        } else {
            ElMessage.error('部分SKU图片保存失败')
        }
    } catch (error) {
        // 错误已由 request.js 拦截器提示，避免重复弹，只复位 loading
        row.loading = false
    }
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
    const reqKeys = new Set()
    let unchangedCount = 0
    let unrecoverableCount = 0
    for (let i = 0; i < selectionRows.length; i++) {
        const row = resolveLiveRow(selectionRows[i])
        const blocked = getBlockedSku(row)
        if (blocked) {
            ElMessage.error(blockedMsg(blocked))
            return
        }
        const changed = getChangedSkus(row)
        if (!changed.length) {
            // 未修改的选择项跳过，不阻断其它已修改的选择项
            unchangedCount++
            continue
        }
        for (const sku of changed) {
            // 同一商品同一颜色分类只提交一次
            const key = row.num_iid + '|' + sku.colorProperties
            if (reqKeys.has(key)) continue
            reqKeys.add(key)
            reqRows.push(buildSkuRequest(row, sku))
            if (isUnrecoverableSku(sku)) unrecoverableCount++
        }
    }
    if (!reqRows.length) {
        ElMessage.error(unchangedCount > 1 ? '所选商品SKU图片均未发生变化，无需修改' : 'SKU图片未发生变化，无需修改')
        return
    }
    let confirmMsg = '即将修改<span class="h-b">' + reqRows.length + '</span>个SKU图片（同颜色分类的SKU会一起换图），确定保存修改？<br />提示：可在修改记录中查看和恢复数据'
    if (unrecoverableCount > 0) {
        confirmMsg += '<br />其中<span class="h-b">' + unrecoverableCount + '</span>个SKU原图未获取到，修改后无法一键恢复'
    }
    ElMessageBox.confirm(
        confirmMsg,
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
    request.post('/api/v1/batch-update-sku-image/batch-save-list', {
        rows: reqRows
    }).then(response => {
        batchSaveLoading.value = false
        const d = response.data
        if (d.code === 0) {
            const data = d.data || {}
            const success = data.success ?? reqRows.length
            const fail = data.fail || 0
            ElMessageBox.alert(
                '成功修改<span class="h-b">' + success + '</span>个SKU' + (fail > 0 ? '，出错<span class="h-b">' + fail + '</span>个SKU' : ''),
                '提示',
                {
                    dangerouslyUseHTMLString: true,
                }
            )
            if (fail === 0) {
                syncSavedRows(reqRows)
                tableRef.value.clearSelection()
                emit('refreshQuota')
            } else {
                formListRef.value.getItems()
            }
        } else {
            ElMessage.error(d.msg || '批量保存失败')
        }
    }).catch(() => {
        // 错误已由 request.js 拦截器提示，避免重复弹，只复位 loading
        batchSaveLoading.value = false
    })
}
// 批量保存成功后同步本地原值与状态（同颜色分类的 SKU 一起同步）
const syncSavedRows = (reqRows) => {
    tableData.value.forEach(row => {
        if (!row.skus || !row.skus.length) return
        row.skus.forEach(sku => {
            const matched = reqRows.some(req => String(req.numIid) == String(row.num_iid) && req.properties === sku.colorProperties)
            if (matched) {
                sku.originalImage = sku.newImage
                sku.originalStatus = 'ok'
                sku.originalMsg = ''
                sku.newImage = ''
                sku.updateStatus = 'success'
                sku.failMsg = null
            }
        })
    })
}

// 图片空间选择：同一时间只处理一个SKU
const pictureSpaceRef = useTemplateRef('pictureSpaceRef')
const editingSku = ref(null)
const openPictureSpace = (sku) => {
    editingSku.value = sku
    pictureSpaceRef.value.dialogVisible = true
}
const handlePictureSelected = (url) => {
    if (editingSku.value) {
        editingSku.value.newImage = url || ''
        editingSku.value = null
    }
}

// 显示修改记录
const detailNumIid = ref()
const detailRef = useTemplateRef('detailRef')
const showDetails = (numIid) => {
    detailNumIid.value = numIid
    detailRef.value.dialogVisible = true
    detailRef.value.dialogTitle = '修改记录 | 商品ID：' + numIid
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

/* 商品信息列字号 12px，与其余列的 .attr-line 保持一致 */
.item-info {
    font-size: 12px;
    /* 表格 .cell 的 23px 行高会被继承，12px 文字上方留出约 5px 行距留白，
       视觉上标题比左侧图片低；收紧行高后首行文字顶部才能与图片顶部齐平 */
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
    min-height: 32px;
    font-size: 12px;
    line-height: 1.6;
}

.sku-pic {
    width: 48px;
    height: 48px;
    border: 1px solid #ebeef5;
    border-radius: 4px;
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
