<template>
    <el-dialog v-model="dialogVisible" title="图片空间" width="1000" draggable :close-on-click-modal="false"
        @opened="handleOpened">
        <div class="picture-space">
            <aside class="ps-aside">
                <el-input v-model="categoryKeyword" placeholder="请输入文件夹名称" clearable class="ps-search">
                    <template #prefix>
                        <el-icon><Search /></el-icon>
                    </template>
                </el-input>
                <div class="ps-categories">
                    <div class="ps-category ps-category-all" :class="{ 'is-active': currentCategoryId === null }"
                        @click="handleCategoryChange(null)">
                        <el-icon class="ps-category-icon"><Files /></el-icon>
                        <span class="ps-category-name">全部图片</span>
                    </div>
                    <el-tree ref="categoryTreeRef" :data="categoryTree" node-key="id"
                        :props="{ label: 'name', children: 'children' }" highlight-current :expand-on-click-node="false"
                        :filter-node-method="filterCategoryNode" @node-click="handleCategoryChange">
                        <template #default="{ data }">
                            <span class="ps-category" :title="data.name">
                                <el-icon class="ps-category-icon"><Folder /></el-icon>
                                <span class="ps-category-name">{{ data.name }}</span>
                            </span>
                        </template>
                    </el-tree>
                </div>
            </aside>
            <section class="ps-main">
                <div class="ps-toolbar">
                    <el-upload action="/api/v1/picture/upload" :headers="uploadHeaders" :data="uploadData"
                        :show-file-list="false" multiple
                        accept="image/jpg,image/bmp,image/gif,image/heic,image/png,image/jpeg,image/webp"
                        :before-upload="beforeUpload" :on-success="handleUploadSuccess" :on-error="handleUploadError">
                        <el-button type="primary" :loading="uploading">本地上传</el-button>
                    </el-upload>
                    <span v-if="props.multiple && selectedPictures.length" class="ps-selected-tip">
                        已选 {{ selectedPictures.length }} 张
                        <el-button link type="primary" @click="clearSelection">清空</el-button>
                    </span>
                </div>
                <div v-loading="loading" class="ps-grid-wrap">
                    <el-empty v-if="!pictures.length" description="暂无图片" :image-size="80" />
                    <div v-else class="ps-grid">
                        <div v-for="picture in pictures" :key="picture.picture_id" class="ps-card"
                            :class="{ 'is-selected': isSelected(picture) }" @click="handlePictureClick(picture)">
                            <div class="ps-thumb">
                                <el-image :src="getThumbUrl(picture.picture_path)" fit="contain" lazy>
                                    <template #error>
                                        <div class="ps-thumb-error">
                                            <el-icon><Picture /></el-icon>
                                        </div>
                                    </template>
                                </el-image>
                                <span v-if="isSelected(picture)" class="ps-check">
                                    <el-icon><Check /></el-icon>
                                </span>
                            </div>
                            <div class="ps-name" :title="picture.title">
                                <el-icon><Picture /></el-icon>
                                <span>{{ picture.title }}</span>
                            </div>
                            <div class="ps-pixel">{{ picture.pixel }}</div>
                        </div>
                    </div>
                </div>
                <el-pagination v-model:current-page="pageNo" v-model:page-size="pageSize"
                    :page-sizes="[20, 40, 80, 100]" :total="pagerTotal" background
                    layout="sizes, prev, pager, next, jumper" class="ps-pagination"
                    @current-change="handlePageChange" @size-change="handleSizeChange" />
            </section>
        </div>
        <template #footer>
            <div class="dialog-footer">
                <el-button @click="dialogVisible = false">取消</el-button>
                <el-button type="primary" :disabled="!selectedPictures.length" @click="handleConfirm">确定</el-button>
            </div>
        </template>
    </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Search, Files, Folder, Picture, Check } from '@element-plus/icons-vue'
import { getPictureCategories, getPicturePictures } from '@/api/picture'

const props = defineProps({
    // 是否多选
    multiple: {
        type: Boolean,
        default: false
    }
})

// 对话框 Visible，父组件可通过 ref 控制
const dialogVisible = ref(false)

// 分类
const categoryTreeRef = ref()
const categoryTree = ref([])
const categoryKeyword = ref('')
// null 表示「全部图片」
const currentCategoryId = ref(null)

const filterCategoryNode = (value, data) => {
    return !value || data.name.includes(value)
}

watch(categoryKeyword, (value) => {
    categoryTreeRef.value?.filter(value.trim())
})

// 图片列表
const pictures = ref([])
const hasNext = ref(false)
const pageNo = ref(1)
const pageSize = ref(40)
const loading = ref(false)

// 淘宝不提供图片总数（pictures.count 暂不支持），分页条总数只为驱动翻页：
// 已加载条数 + 存在下一页时补 1，保证「下一页」可用
const pagerTotal = computed(() => {
    const loaded = (pageNo.value - 1) * pageSize.value + pictures.value.length
    return loaded + (hasNext.value ? 1 : 0)
})

// 已选图片
const selectedPictures = ref([])

// 分类名里带有全角空格缩进，这里去掉，层级交给 parent_id 维护
const buildCategoryTree = (list) => {
    const nodeMap = new Map()
    list.forEach((item) => {
        nodeMap.set(String(item.picture_category_id), {
            id: String(item.picture_category_id),
            name: (item.picture_category_name || '').replace(/^[\s\u3000]+/, ''),
            raw: item,
            children: []
        })
    })
    const tree = []
    list.forEach((item) => {
        const node = nodeMap.get(String(item.picture_category_id))
        const parent = nodeMap.get(String(item.parent_id))
        if (parent) {
            parent.children.push(node)
        } else {
            tree.push(node)
        }
    })
    return tree
}

// Go 统一返回 { code, msg, data }，取出业务数据
const getPayload = (response) => {
    const body = response.data || {}
    if (body.code !== undefined && body.code !== 0) {
        ElMessage.error(body.msg || '请求失败')
        return null
    }
    return body.data ?? body
}

const getCategories = () => {
    return getPictureCategories().then((response) => {
        const data = getPayload(response)
        if (!data) {
            return false
        }
        categoryTree.value = buildCategoryTree(data.picture_categories || [])
        categoryTreeRef.value?.setCurrentKey(null)
        return true
    }).catch((error) => {
        console.error('获取图片空间分类失败', error)
        return false
    })
}

const getPictures = async (retried = false) => {
    loading.value = true
    const params = {
        page_no: pageNo.value,
        page_size: pageSize.value
    }
    if (currentCategoryId.value !== null) {
        params.picture_category_id = currentCategoryId.value
    }
    try {
        const response = await getPicturePictures(params)
        const data = getPayload(response)
        const list = data ? (data.pictures || []) : []
        // 无总数可用，满页即认为还有下一页，不足一页说明已到末页；
        // retried 表示刚因翻到空页回退而来，此时该页就是末页
        hasNext.value = retried ? false : list.length >= pageSize.value
        pictures.value = list
        // 末页恰好整页（或图片被删）时可能翻到空页，自动回退一页
        if (!list.length && pageNo.value > 1 && !retried) {
            pageNo.value -= 1
            await getPictures(true)
        }
        return true
    } catch (error) {
        pictures.value = []
        hasNext.value = false
        console.error('获取图片空间图片失败', error)
        return false
    } finally {
        loading.value = false
    }
}

// 切换文件夹
const handleCategoryChange = (data) => {
    if (data) {
        currentCategoryId.value = data.raw.picture_category_id
    } else {
        categoryTreeRef.value?.setCurrentKey(null)
        currentCategoryId.value = null
    }
    pageNo.value = 1
    getPictures()
}

const handlePageChange = () => {
    getPictures()
}

const handleSizeChange = () => {
    pageNo.value = 1
    getPictures()
}

// 缩略图，沿用 alicdn 的图片后缀裁剪
const getThumbUrl = (url) => {
    return url ? `${url}_240x240.jpg` : ''
}

// 选择图片
const isSelected = (picture) => {
    return selectedPictures.value.some((item) => item.picture_id === picture.picture_id)
}

const handlePictureClick = (picture) => {
    if (props.multiple) {
        const index = selectedPictures.value.findIndex((item) => item.picture_id === picture.picture_id)
        if (index > -1) {
            selectedPictures.value.splice(index, 1)
        } else {
            selectedPictures.value.push(picture)
        }
    } else {
        // 单选：点击即替换当前选择，再次点击不取消，避免误操作清空
        selectedPictures.value = [picture]
    }
}

const clearSelection = () => {
    selectedPictures.value = []
}

// 本地图片上传
const uploadHeaders = computed(() => {
    return {
        Authorization: `Bearer ${localStorage.getItem('token')}`
    }
})

// 上传到当前选中的文件夹；「全部图片」下传 0，由后端上传到默认分类
const uploadData = computed(() => {
    return {
        title_prefix: '图片空间',
        picture_category_id: currentCategoryId.value === null ? '0' : String(currentCategoryId.value)
    }
})

const uploadPending = ref(0)
const uploading = computed(() => uploadPending.value > 0)

const beforeUpload = (rawFile) => {
    const validTypes = ['image/jpg', 'image/bmp', 'image/gif', 'image/heic', 'image/png', 'image/jpeg', 'image/webp']
    if (!validTypes.includes(rawFile.type)) {
        ElMessage.error('仅支持jpg/bmp/gif/heic/png/jpeg/webp格式')
        return false
    }
    if (rawFile.size / 1024 / 1024 > 5) {
        ElMessage.error('文件大小不超过5MB')
        return false
    }
    uploadPending.value++
    return true
}

const handleUploadSuccess = (response) => {
    uploadPending.value--
    if (response.code !== 0) {
        ElMessage.error(response.msg || '上传失败')
        return
    }
    ElMessage.success('上传成功')
    pageNo.value = 1
    getPictures()
}

const handleUploadError = () => {
    uploadPending.value--
    ElMessage.error('上传失败')
}

// 首次打开时加载数据；之后再次打开沿用上次的分类、页码和图片列表，不重复刷新
const loaded = ref(false)
const handleOpened = () => {
    clearSelection()
    if (loaded.value) {
        categoryTreeRef.value?.setCurrentKey(currentCategoryId.value === null ? null : String(currentCategoryId.value))
        return
    }
    categoryKeyword.value = ''
    currentCategoryId.value = null
    pageNo.value = 1
    Promise.all([getCategories(), getPictures()]).then(([categoriesOk, picturesOk]) => {
        // 全部加载成功后才标记，避免首次请求失败后再打开无法重试
        loaded.value = categoriesOk && picturesOk
    })
}

// 确定：单选返回图片URL字符串，多选返回URL数组
const emit = defineEmits(['get-selection-picture'])
const handleConfirm = () => {
    const urls = selectedPictures.value.map((item) => item.picture_path)
    dialogVisible.value = false
    emit('get-selection-picture', props.multiple ? urls : urls[0])
}

defineExpose({
    dialogVisible,
    selectedPictures
})
</script>

<style scoped>
.picture-space {
    display: flex;
    height: 560px;
}

.ps-aside {
    display: flex;
    flex-direction: column;
    flex: none;
    width: 210px;
    padding-right: 12px;
    border-right: 1px solid var(--el-border-color-lighter);
}

.ps-search {
    margin: 12px 0;
}

.ps-categories {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
}

.ps-category-all {
    border-radius: 4px;
}

.ps-category {
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 0;
    height: 36px;
    padding: 0 8px;
    font-size: 14px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    box-sizing: border-box;
}

.ps-category:hover {
    background: var(--el-fill-color-light);
}

.ps-category.is-active,
:deep(.el-tree-node.is-current > .el-tree-node__content) {
    background: var(--el-fill-color-light);
    font-weight: 500;
}

.ps-category-icon {
    flex: none;
    margin-right: 6px;
    color: var(--el-text-color-secondary);
}

.ps-category-name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}

.ps-main {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    padding-left: 16px;
}

.ps-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
}

.ps-selected-tip {
    font-size: 13px;
    color: var(--el-text-color-secondary);
}

.ps-grid-wrap {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
}

.ps-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: 12px;
    padding: 2px;
}

.ps-card {
    padding: 4px;
    border: 2px solid transparent;
    border-radius: 6px;
    cursor: pointer;
}

.ps-card:hover {
    background: var(--el-fill-color-lighter);
}

.ps-card.is-selected {
    border-color: var(--el-color-primary);
}

.ps-thumb {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 108px;
    overflow: hidden;
    background: var(--el-fill-color-light);
    border-radius: 4px;
}

.ps-thumb :deep(.el-image) {
    width: 100%;
    height: 100%;
}

.ps-thumb-error {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    font-size: 22px;
    color: var(--el-text-color-placeholder);
}

.ps-check {
    position: absolute;
    top: 4px;
    right: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    font-size: 12px;
    color: #fff;
    background: var(--el-color-primary);
    border-radius: 50%;
}

.ps-name {
    display: flex;
    align-items: center;
    margin-top: 6px;
    font-size: 12px;
    color: var(--el-text-color-primary);
}

.ps-name .el-icon {
    flex: none;
    margin-right: 4px;
    color: var(--el-color-primary);
}

.ps-name span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}

.ps-pixel {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    text-align: center;
}

.ps-pagination {
    justify-content: flex-end;
    margin-top: 12px;
}

:deep(.el-tree-node__content) {
    height: 36px;
}

.dialog-footer {
    padding-right: 15px;
}
</style>
