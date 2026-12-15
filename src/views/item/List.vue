<template>
  <div class="item-page">
    <!-- 状态页签 + 更新数据 -->
    <div class="status-bar">
      <div class="status-tabs">
        <div v-for="tab in statusTabs" :key="tab.value" class="status-tab"
          :class="{ active: status === tab.value }" @click="handleStatusChange(tab.value)">
          {{ tab.label }}({{ counts[tab.value] || 0 }})
        </div>
      </div>
      <div class="refresh-link" :class="{ loading: refreshing }" @click="handleRefresh">
        <el-icon>
          <Refresh />
        </el-icon>
        <span>{{ refreshing ? '更新中' : '更新数据' }}</span>
      </div>
    </div>

    <!-- 筛选区 -->
    <div class="filter-panel">
      <div class="filter-grid">
        <div class="filter-item">
          <div class="filter-label">店铺分类</div>
          <el-tree-select v-model="filters.shopCategory" :data="shopCategories" multiple show-checkbox default-expand-all
            :render-after-expand="false" collapse-tags collapse-tags-tooltip clearable placeholder="全部分类"
            class="filter-control" />
        </div>

        <div v-for="f in textFilters" :key="f.key" class="filter-item">
          <div class="filter-label">{{ f.label }}</div>
          <el-input v-model="filters[f.key]" :placeholder="f.placeholder" clearable class="filter-control"
            @keyup.enter="handleSearch" />
        </div>

        <div class="filter-item">
          <div class="filter-label">商品价格</div>
          <div class="range-inputs">
            <el-input v-model="filters.priceMin" placeholder="最低" class="range-input"
              @input="handleRangeInput('priceMin', true)" />
            <span class="range-sep">—</span>
            <el-input v-model="filters.priceMax" placeholder="最高" class="range-input"
              @input="handleRangeInput('priceMax', true)" />
          </div>
        </div>

        <div class="filter-item">
          <div class="filter-label">商品库存</div>
          <div class="range-inputs">
            <el-input v-model="filters.stockMin" placeholder="最低" class="range-input"
              @input="handleRangeInput('stockMin')" />
            <span class="range-sep">—</span>
            <el-input v-model="filters.stockMax" placeholder="最高" class="range-input"
              @input="handleRangeInput('stockMax')" />
          </div>
        </div>

        <div class="filter-item">
          <div class="filter-label">商品销量</div>
          <div class="range-inputs">
            <el-input v-model="filters.soldMin" placeholder="最低" class="range-input"
              @input="handleRangeInput('soldMin')" />
            <span class="range-sep">—</span>
            <el-input v-model="filters.soldMax" placeholder="最高" class="range-input"
              @input="handleRangeInput('soldMax')" />
          </div>
        </div>
      </div>

      <!-- 高级搜索 -->
      <div v-show="advancedVisible" class="filter-grid advanced-grid">
        <div class="filter-item">
          <div class="filter-label filter-label-row">
            <span>运费模板</span>
            <span class="postage-refresh" :class="{ loading: postageRefreshing }" @click="handleRefreshPostageTemplates">
              <el-icon :class="{ 'is-loading': postageRefreshing }">
                <Refresh />
              </el-icon>
              <span>{{ postageRefreshing ? '刷新中' : '刷新' }}</span>
            </span>
          </div>
          <el-select v-model="filters.postageId" :loading="postageLoading" clearable filterable placeholder="全部模板"
            class="filter-control">
            <el-option v-for="item in postageTemplates" :key="item.postageId" :label="item.name"
              :value="item.postageId" />
          </el-select>
        </div>

        <div class="filter-item">
          <div class="filter-label">商品条形码</div>
          <el-input v-model="filters.barcode" placeholder="请输入商品条形码" clearable class="filter-control"
            @keyup.enter="handleSearch" />
        </div>

        <div class="filter-item">
          <div class="filter-label">发票</div>
          <el-select v-model="filters.hasInvoice" clearable placeholder="全部" class="filter-control">
            <el-option label="有发票" :value="1" />
            <el-option label="无发票" :value="0" />
          </el-select>
        </div>

        <div class="filter-item">
          <div class="filter-label">保修服务</div>
          <el-select v-model="filters.hasWarranty" clearable placeholder="全部" class="filter-control">
            <el-option label="支持保修" :value="1" />
            <el-option label="不支持保修" :value="0" />
          </el-select>
        </div>

        <div class="filter-item">
          <div class="filter-label">商品类型</div>
          <el-select v-model="filters.type" clearable placeholder="全部" class="filter-control">
            <el-option label="一口价" value="fixed" />
            <el-option label="拍卖" value="auction" />
          </el-select>
        </div>
      </div>

      <div class="filter-footer">
        <el-button link type="primary" class="advanced-toggle" @click="toggleAdvanced">
          <span>{{ advancedVisible ? '收起高级搜索' : '高级搜索' }}</span>
          <el-icon class="el-icon--right">
            <ArrowUp v-if="advancedVisible" />
            <ArrowDown v-else />
          </el-icon>
        </el-button>
        <div class="filter-actions">
          <el-button type="primary" :loading="loading" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </div>
      </div>
    </div>

    <!-- 操作工具条 -->
    <div class="toolbar">
      <el-checkbox :model-value="allSelected" :indeterminate="indeterminate" @change="handleSelectAll" />
      <span class="selected-count">已选 {{ selection.length }}个</span>
      <el-button v-if="status === 'onsale'" size="default" :disabled="!selection.length"
        @click="handleBatch('delist')">批量下架</el-button>
      <el-button v-else size="default" :disabled="!selection.length" @click="handleBatch('list')">批量上架</el-button>
      <el-dropdown trigger="click" :disabled="!selection.length" @command="handleBatchModify">
        <el-button size="default" :disabled="!selection.length">
          批量修改
          <el-icon class="el-icon--right">
            <ArrowDown />
          </el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="/batch-update/price">修改价格</el-dropdown-item>
            <el-dropdown-item command="/batch-update/stock">修改库存</el-dropdown-item>
            <el-dropdown-item command="/batch-update/title-v2">修改标题</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button size="default" @click="router.push('/item/export')">导出商品</el-button>
      <el-dropdown trigger="click" @command="handleMoreCommand">
        <el-button size="default">
          更多功能
          <el-icon class="el-icon--right">
            <ArrowDown />
          </el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="selectAll">全选本页</el-dropdown-item>
            <el-dropdown-item command="clearSelection" :disabled="!selection.length">取消选择</el-dropdown-item>
            <el-dropdown-item command="copyIds" :disabled="!selection.length">复制选中商品ID</el-dropdown-item>
            <el-dropdown-item command="copyLinks" :disabled="!selection.length">复制选中商品链接</el-dropdown-item>
            <el-dropdown-item command="reload" divided>刷新列表</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <!-- 商品表格 -->
    <el-table ref="tableRef" v-loading="loading" :data="rows" row-key="numIid" class="item-table"
      empty-text="暂无商品" @selection-change="handleSelectionChange" @sort-change="handleSortChange">
      <el-table-column type="selection" width="44" />

      <el-table-column label="商品信息" min-width="260">
        <template #default="{ row }">
          <div class="item-cell">
            <div class="item-thumb">
              <el-image v-if="row.picUrl" :src="getPictureThumbUrl(row.picUrl, '120x120')" fit="cover"
                class="thumb-img">
                <template #error>
                  <div class="thumb-empty"></div>
                </template>
              </el-image>
              <div v-else class="thumb-empty"></div>
              <!-- <span v-if="row.picUrl" class="thumb-badge">主图</span> -->
            </div>
            <div class="item-info">
              <div class="item-title-row">
                <div class="item-title" @click="openItem(row)">{{ row.title || '—' }}</div>
                <el-icon class="field-icon" @click.stop="handleFieldIcon('title', row)">
                  <Edit />
                </el-icon>
              </div>
              <div class="item-meta">
                <span>ID: {{ row.numIid }}</span>
                <el-icon class="copy-icon field-icon" @click.stop="copyText(row.numIid)">
                  <CopyDocument />
                </el-icon>
              </div>
              <div class="item-meta">商家编码: {{ row.outerId || '未设置商家编码' }}</div>
              <div class="item-tags">
                <span class="mini-tag">{{ row.skuCount || 0 }}个SKU</span>
              </div>
            </div>
          </div>
        </template>
      </el-table-column>

      <el-table-column prop="price" label="价格" width="104" sortable="custom">
        <template #default="{ row }">
          <div class="field-cell">
            <span class="price-text">¥ {{ formatMoney(row.price) }}</span>
            <el-icon class="field-icon" @click.stop="handleFieldIcon('price', row)">
              <Edit />
            </el-icon>
          </div>
        </template>
      </el-table-column>

      <el-table-column prop="quantity" label="库存" width="90" sortable="custom">
        <template #default="{ row }">
          <div class="field-cell">
            <span class="number-text">{{ row.quantity ?? 0 }}</span>
            <el-icon class="field-icon" @click.stop="handleFieldIcon('quantity', row)">
              <Edit />
            </el-icon>
          </div>
        </template>
      </el-table-column>

      <el-table-column prop="soldQuantity" label="销量" width="76" sortable="custom">
        <template #default="{ row }">
          <span class="number-text">{{ row.soldQuantity ?? 0 }}</span>
        </template>
      </el-table-column>

      <el-table-column label="运费/时效" width="138">
        <template #default="{ row }">
          <div class="freight-cell">
            <div class="field-cell">
              <span>{{ row.freightTemplateName || '—' }}</span>
              <el-icon class="field-icon" @click.stop="handleFieldIcon('freight', row)">
                <Edit />
              </el-icon>
            </div>
            <div class="field-cell">
              <span>{{ row.deliveryTimeDesc || '—' }}</span>
              <el-icon class="field-icon" @click.stop="handleFieldIcon('delivery', row)">
                <Edit />
              </el-icon>
            </div>
          </div>
        </template>
      </el-table-column>

      <el-table-column prop="delistTime" width="164">
        <template #header>
          <el-popover v-model:visible="timeSortVisible" trigger="click" placement="bottom-start" :width="164">
            <template #reference>
              <span class="time-sort-trigger" :class="{ active: activeTimeSort }">
                <span>{{ timeSortLabel }}</span>
                <el-icon class="time-sort-arrow">
                  <ArrowUp v-if="activeTimeSort && sortState.order === 'asc'" />
                  <ArrowDown v-else-if="activeTimeSort" />
                  <Sort v-else />
                </el-icon>
              </span>
            </template>
            <div class="time-sort-panel">
              <div v-for="opt in timeSortOptions" :key="opt.prop" class="time-sort-item">
                <span class="time-sort-name">{{ opt.label }}</span>
                <span class="time-sort-actions">
                  <span class="time-sort-btn" :class="{ active: isTimeSort(opt.prop, 'asc') }" title="升序"
                    @click="applyTimeSort(opt.prop, 'asc')">
                    <el-icon>
                      <ArrowUp />
                    </el-icon>
                  </span>
                  <span class="time-sort-btn" :class="{ active: isTimeSort(opt.prop, 'desc') }" title="降序"
                    @click="applyTimeSort(opt.prop, 'desc')">
                    <el-icon>
                      <ArrowDown />
                    </el-icon>
                  </span>
                </span>
              </div>
            </div>
          </el-popover>
        </template>
        <template #default="{ row }">
          <div class="time-cell">
            <div>创建 {{ row.created || '—' }}</div>
            <div>修改 {{ row.modified || '—' }}</div>
            <div>上架 {{ row.listTime || '—' }}</div>
            <div>下架 {{ row.delistTime || '—' }}</div>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="操作" width="138">
        <template #default="{ row }">
          <div class="ops-cell">
            <el-button link type="primary" size="small" @click="openItem(row)">编辑</el-button>
            <el-button link type="primary" size="small" @click="handleToggleStatus(row)">
              {{ row.approveStatus === 'onsale' ? '下架' : '上架' }}
            </el-button>
            <el-dropdown trigger="click" @command="(cmd) => handleRowCommand(cmd, row)">
              <el-button link type="primary" size="small">
                更多
                <el-icon class="el-icon--right">
                  <ArrowDown />
                </el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="copyId">复制商品ID</el-dropdown-item>
                  <el-dropdown-item command="copyLink">复制商品链接</el-dropdown-item>
                  <el-dropdown-item command="timing" divided>设置定时上下架</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <div class="pagination-bar">
      <el-pagination v-model:current-page="currentPage" v-model:page-size="pageSize" :page-sizes="[20, 50, 100]"
        :total="total" background layout="total, sizes, prev, pager, next, jumper"
        @current-change="loadList" @size-change="handleSizeChange" />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, ArrowUp, CopyDocument, Edit, Refresh, Sort } from '@element-plus/icons-vue'
import { batchListDelist, getItemList, getPostageTemplates, getSellerCats, refreshItems, refreshPostageTemplates } from '@/api/item'
import { copyText, formatMoney, getItemUrl, getPictureThumbUrl } from '@/utils/index'

const router = useRouter()

const statusTabs = [
  { label: '出售中', value: 'onsale' },
  { label: '仓库中', value: 'instock' },
  { label: '已售完', value: 'soldout' }
]
const status = ref('onsale')
const counts = reactive({ onsale: 0, instock: 0, soldout: 0 })
const rows = ref([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const loading = ref(false)
const refreshing = ref(false)
const selection = ref([])
const shopCategories = ref([])
const sortState = reactive({ prop: '', order: '' })
const tableRef = useTemplateRef('tableRef')

// 时间列排序：支持按创建/修改/上架/下架时间切换字段与升降序
const timeSortOptions = [
  { prop: 'created', label: '创建时间' },
  { prop: 'modified', label: '修改时间' },
  { prop: 'listTime', label: '上架时间' },
  { prop: 'delistTime', label: '下架时间' }
]
const timeSortVisible = ref(false)
const activeTimeSort = computed(() => timeSortOptions.some(opt => opt.prop === sortState.prop))
const timeSortLabel = computed(() => timeSortOptions.find(opt => opt.prop === sortState.prop)?.label || '时间')

// 文本类筛选：matchMode 为固定匹配模式，模糊 = 模糊匹配，精准 = 精确匹配
const textFilters = [
  {
    key: 'title',
    label: '商品标题',
    placeholder: '请输入商品标题',
    matchMode: 'fuzzy'
  },
  {
    key: 'itemOuterId',
    label: '商品编码',
    placeholder: '请输入商品编码',
    matchMode: 'fuzzy'
  },
  {
    key: 'skuOuterId',
    label: 'SKU编码',
    placeholder: '请输入SKU编码',
    matchMode: 'fuzzy'
  },
  {
    key: 'numIid',
    label: '商品ID',
    placeholder: '请输入商品ID',
    matchMode: 'exact'
  },
  {
    key: 'artNo',
    label: '货号款号',
    placeholder: '请输入货号款号',
    matchMode: 'fuzzy'
  }
]

const createDefaultFilters = () => {
  const base = {
    shopCategory: [],
    priceMin: '',
    priceMax: '',
    stockMin: '',
    stockMax: '',
    soldMin: '',
    soldMax: '',
    // 高级搜索
    postageId: '',
    barcode: '',
    hasInvoice: '',
    hasWarranty: '',
    type: ''
  }
  textFilters.forEach(f => {
    base[f.key] = ''
  })
  return base
}

const filters = reactive(createDefaultFilters())

// 高级搜索展开状态 + 运费模板选项（首次展开时懒加载）
const advancedVisible = ref(false)
const postageTemplates = ref([])
const postageLoading = ref(false)
const postageRefreshing = ref(false)
let postageLoaded = false

const loadPostageTemplates = () => {
  postageLoading.value = true
  getPostageTemplates().then(response => {
    postageTemplates.value = response.data?.data || []
    postageLoaded = true
  }).catch(() => {
    // 错误提示已由 request.js 统一处理
  }).finally(() => {
    postageLoading.value = false
  })
}

const toggleAdvanced = () => {
  advancedVisible.value = !advancedVisible.value
  if (advancedVisible.value && !postageLoaded && !postageLoading.value) {
    loadPostageTemplates()
  }
}

// 通知后端刷新运费模板，成功后用返回结果更新选项
const handleRefreshPostageTemplates = () => {
  if (postageRefreshing.value) {
    return
  }
  postageRefreshing.value = true
  refreshPostageTemplates().then(response => {
    const list = response.data?.data
    if (Array.isArray(list)) {
      postageTemplates.value = list
      postageLoaded = true
    } else {
      loadPostageTemplates()
    }
    ElMessage.success('运费模板已刷新')
  }).catch(() => {
    // 错误提示已由 request.js 统一处理
  }).finally(() => {
    postageRefreshing.value = false
  })
}

// 空值统一转 null（el-select 清空后可能是 ''/null/undefined）
const emptyToNull = (val) => (val === '' || val === null || val === undefined ? null : val)

// 区间输入：仅允许非负数字，允许为空（空表示不限制）；价格支持两位小数
const handleRangeInput = (key, allowDecimal = false) => {
  let val = String(filters[key] ?? '').replace(allowDecimal ? /[^\d.]/g : /\D/g, '')
  if (allowDecimal) {
    const [intPart, ...decimalParts] = val.split('.')
    const decimalPart = decimalParts.join('').slice(0, 2)
    val = decimalParts.length ? `${intPart}.${decimalPart}` : intPart
    // 兼容直接输入「.」的情况，避免转成 NaN
    if (val.startsWith('.')) {
      val = `0${val}`
    }
  }
  filters[key] = val.replace(/^0+(?=\d)/, '')
}

const allSelected = computed(() => rows.value.length > 0 && selection.value.length === rows.value.length)
const indeterminate = computed(() => selection.value.length > 0 && selection.value.length < rows.value.length)

// 请求体：文本筛选统一带匹配模式，模糊/其余按精确处理
const buildQuery = () => {
  // 店铺分类：勾选根节点「全部分类」(id=0) 视为不筛选，统一发空数组
  const rawCats = filters.shopCategory || []
  const query = {
    status: status.value,
    shopCategory: rawCats.includes(0) ? [] : rawCats,
    priceMin: filters.priceMin === '' ? null : Number(filters.priceMin),
    priceMax: filters.priceMax === '' ? null : Number(filters.priceMax),
    stockMin: filters.stockMin === '' ? null : Number(filters.stockMin),
    stockMax: filters.stockMax === '' ? null : Number(filters.stockMax),
    soldMin: filters.soldMin === '' ? null : Number(filters.soldMin),
    soldMax: filters.soldMax === '' ? null : Number(filters.soldMax),
    // 高级搜索条件
    postageId: emptyToNull(filters.postageId),
    barcode: (filters.barcode || '').trim(),
    hasInvoice: emptyToNull(filters.hasInvoice),
    hasWarranty: emptyToNull(filters.hasWarranty),
    type: filters.type || '',
    sort: sortState.prop,
    order: sortState.order,
    page: currentPage.value,
    pageSize: pageSize.value
  }
  textFilters.forEach(f => {
    query[f.key] = (filters[f.key] || '').trim()
    query[f.key + 'Mode'] = f.matchMode
  })
  return query
}

// 页签数量由后端按店铺全量统计，不受筛选条件影响，直接用列表接口返回的 counts
const loadList = () => {
  loading.value = true
  getItemList(buildQuery()).then(response => {
    const data = response.data?.data || {}
    rows.value = data.rows || []
    total.value = data.total || 0
    if (data.counts) {
      Object.assign(counts, data.counts)
    }
  }).catch(() => {
    // 错误提示已由 request.js 统一处理
  }).finally(() => {
    loading.value = false
  })
}

const handleStatusChange = (value) => {
  if (status.value === value) {
    return
  }
  status.value = value
  currentPage.value = 1
  tableRef.value?.clearSelection()
  loadList()
}

const handleSearch = () => {
  currentPage.value = 1
  tableRef.value?.clearSelection()
  loadList()
}

const handleReset = () => {
  Object.assign(filters, createDefaultFilters())
  sortState.prop = ''
  sortState.order = ''
  tableRef.value?.clearSort()
  currentPage.value = 1
  tableRef.value?.clearSelection()
  loadList()
}

const handleSizeChange = () => {
  currentPage.value = 1
  loadList()
}

const handleSortChange = ({ prop, order }) => {
  if (!order) {
    sortState.prop = ''
    sortState.order = ''
  } else {
    sortState.prop = prop
    sortState.order = order === 'ascending' ? 'asc' : 'desc'
  }
  currentPage.value = 1
  loadList()
}

const isTimeSort = (prop, order) => sortState.prop === prop && sortState.order === order

// 时间列排序：再次点击已选中的方向则取消排序
const applyTimeSort = (prop, order) => {
  tableRef.value?.clearSort()
  if (isTimeSort(prop, order)) {
    sortState.prop = ''
    sortState.order = ''
  } else {
    sortState.prop = prop
    sortState.order = order
  }
  timeSortVisible.value = false
  currentPage.value = 1
  loadList()
}

const handleSelectionChange = (val) => {
  selection.value = val
}

const handleSelectAll = (val) => {
  tableRef.value?.clearSelection()
  if (val) {
    tableRef.value?.toggleAllSelection()
  }
}

// 更新数据：先从淘宝同步，再刷新当前列表
const handleRefresh = () => {
  if (refreshing.value) {
    return
  }
  refreshing.value = true
  refreshItems().then(() => {
    ElMessage.success('数据已更新')
    loadList()
  }).catch(() => {
    // 错误提示已由 request.js 统一处理
  }).finally(() => {
    refreshing.value = false
  })
}

const doBatchListDelist = (numIids, action) => {
  return batchListDelist({ numIids, action }).then(response => {
    const data = response.data?.data || {}
    const actionText = action === 'list' ? '上架' : '下架'
    if (data.failCount) {
      ElMessage.warning(`${actionText}完成：成功 ${data.successCount || 0} 个，失败 ${data.failCount} 个`)
    } else {
      ElMessage.success(`${actionText}成功`)
    }
    tableRef.value?.clearSelection()
    loadList()
  }).catch(() => {
    // 错误提示已由 request.js 统一处理
  })
}

const handleBatch = (action) => {
  const actionText = action === 'list' ? '上架' : '下架'
  ElMessageBox.confirm(`确定将选中的 ${selection.value.length} 个商品${actionText}吗？`, '提示', {
    type: 'warning'
  }).then(() => {
    doBatchListDelist(selection.value.map(row => row.numIid), action)
  }).catch(() => { })
}

const handleToggleStatus = (row) => {
  const action = row.approveStatus === 'onsale' ? 'delist' : 'list'
  const actionText = action === 'list' ? '上架' : '下架'
  ElMessageBox.confirm(`确定将该商品${actionText}吗？`, '提示', { type: 'warning' }).then(() => {
    doBatchListDelist([row.numIid], action)
  }).catch(() => { })
}

const handleBatchModify = (path) => {
  router.push(path)
}

const handleMoreCommand = (command) => {
  if (command === 'selectAll') {
    handleSelectAll(true)
  } else if (command === 'clearSelection') {
    tableRef.value?.clearSelection()
  } else if (command === 'copyIds') {
    copyText(selection.value.map(row => row.numIid).join(','))
  } else if (command === 'copyLinks') {
    copyText(selection.value.map(row => getItemUrl(row.numIid)).join('\n'))
  } else if (command === 'reload') {
    loadList()
  }
}

const openItem = (row) => {
  window.open(getItemUrl(row.numIid), '_blank')
}

// 字段编辑图标：暂为占位，后续再接具体编辑逻辑
const handleFieldIcon = () => {
  ElMessage.info('该功能正在开发中，敬请期待')
}

const handleRowCommand = (command, row) => {
  if (command === 'copyId') {
    copyText(row.numIid)
  } else if (command === 'copyLink') {
    copyText(getItemUrl(row.numIid))
  } else if (command === 'timing') {
    router.push('/timing-list-delist/new')
  }
}

// 店铺分类（与商品选择弹窗共用同一接口）
const loadShopCategories = () => {
  getSellerCats().then(response => {
    if (response.data?.msg !== undefined) {
      ElMessage.error(`获取店铺分类出错：${response.data.msg}`)
    } else {
      shopCategories.value = response.data || []
    }
  }).catch(() => {
    // 错误提示已由 request.js 统一处理
  })
}

onMounted(() => {
  loadShopCategories()
  loadList()
})
</script>

<style scoped>
.item-page {
  padding-bottom: 8px;
}

/* ===== 状态页签 ===== */
.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 46px;
  border-bottom: 1px solid #F0F1F3;
}

.status-tabs {
  display: flex;
  align-items: stretch;
  height: 100%;
  gap: 32px;
}

.status-tab {
  position: relative;
  display: flex;
  align-items: center;
  font-size: 14px;
  color: #4E5969;
  cursor: pointer;
  transition: color 0.2s;
}

.status-tab:hover {
  color: #0089FA;
}

.status-tab.active {
  color: #0089FA;
  font-weight: 600;
}

.status-tab.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: #0089FA;
}

.refresh-link {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #0089FA;
  cursor: pointer;
  user-select: none;
}

.refresh-link.loading {
  color: #86909C;
  cursor: default;
}

/* ===== 筛选区 ===== */
.filter-panel {
  margin: 12px 0;
  padding: 14px 16px;
  background: #FBFBF7;
  border: 1px solid #F2F1EA;
  border-radius: 8px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px 20px;
  align-items: start;
}

.filter-label {
  margin-bottom: 6px;
  font-size: 12px;
  line-height: 1;
  color: #86909C;
}

.filter-label-row {
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  gap: 8px;
}

.postage-refresh {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  line-height: 1;
  color: #0089FA;
  cursor: pointer;
  user-select: none;
  transition: color 0.2s;
}

.postage-refresh:hover {
  color: #0066CC;
}

.postage-refresh.loading {
  color: #86909C;
  cursor: default;
}

.postage-refresh .el-icon {
  font-size: 12px;
}

.filter-control {
  width: 100%;
}

.range-inputs {
  display: flex;
  align-items: center;
  gap: 6px;
}

.range-input {
  flex: 1;
  min-width: 0;
}

.range-sep {
  color: #C0C4CC;
  font-size: 12px;
}

.filter-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ===== 高级搜索 ===== */
.advanced-grid {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed #E5E6EB;
}

.filter-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
}

.advanced-toggle {
  font-size: 13px;
}

.advanced-toggle .el-icon {
  margin-left: 2px;
}

/* ===== 工具条 ===== */
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 0 12px;
}

.selected-count {
  margin-right: 6px;
  font-size: 13px;
  color: #4E5969;
}

/* ===== 表格 ===== */
.item-table {
  --el-table-border-color: #F0F1F3;
  font-size: 13px;
  width: 100%;
}

.item-table :deep(th.el-table__cell) {
  background: #FAFAFA;
  color: #4E5969;
  font-weight: 500;
}

.item-table :deep(td.el-table__cell) {
  padding: 10px 0;
}

.item-cell {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.item-thumb {
  position: relative;
  flex-shrink: 0;
  width: 62px;
  height: 62px;
  border-radius: 4px;
  overflow: hidden;
  background: #F7F8FA;
}

.thumb-img {
  display: block;
  width: 100%;
  height: 100%;
}

.thumb-empty {
  width: 100%;
  height: 100%;
  background: #F7F8FA;
}

.thumb-badge {
  position: absolute;
  left: 0;
  bottom: 0;
  padding: 0 4px;
  font-size: 10px;
  line-height: 14px;
  color: #fff;
  background: rgba(244, 102, 21, 0.92);
  border-radius: 0 4px 0 0;
}

.item-info {
  flex: 1;
  min-width: 0;
}

.item-title-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.item-title {
  display: -webkit-box;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  line-height: 1.45;
  color: #1D2129;
  cursor: pointer;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.item-title:hover {
  color: #0089FA;
}

.item-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 3px;
  font-size: 12px;
  color: #86909C;
}

.copy-icon {
  cursor: pointer;
  color: #A9B2BD;
}

.copy-icon:hover {
  color: #0089FA;
}

/* 字段操作小图标：默认隐藏，鼠标悬浮行时显示 */
.field-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.field-icon {
  flex-shrink: 0;
  cursor: pointer;
  color: #A9B2BD;
  opacity: 0;
  transition: opacity 0.2s, color 0.2s;
}

.item-table :deep(.el-table__row:hover) .field-icon {
  opacity: 1;
}

.field-icon:hover {
  color: #0089FA;
}

.item-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 5px;
}

.mini-tag {
  padding: 0 6px;
  font-size: 11px;
  line-height: 16px;
  color: #0089FA;
  background: #F2F8FF;
  border: 1px solid #BBDDFB;
  border-radius: 3px;
}

.mini-tag.link {
  cursor: pointer;
}

.mini-tag.link:hover {
  background: #E3F1FF;
}

.price-text {
  font-size: 13px;
  color: #1D2129;
}

.number-text {
  font-size: 13px;
  color: #1D2129;
}

.freight-cell,
.time-cell {
  font-size: 12px;
  line-height: 1.85;
  color: #4E5969;
}

.time-cell div {
  white-space: nowrap;
}

/* ===== 时间列排序 ===== */
.time-sort-trigger {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
  user-select: none;
  transition: color 0.2s;
}

.time-sort-trigger:hover,
.time-sort-trigger.active {
  color: #0089FA;
}

.time-sort-arrow {
  font-size: 12px;
}

.time-sort-panel {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.time-sort-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 28px;
  padding: 0 2px 0 6px;
  border-radius: 4px;
}

.time-sort-item:hover {
  background: #F5F7FA;
}

.time-sort-name {
  font-size: 13px;
  color: #4E5969;
}

.time-sort-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.time-sort-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  font-size: 12px;
  color: #A9B2BD;
  border-radius: 4px;
  cursor: pointer;
  transition: color 0.2s, background 0.2s;
}

.time-sort-btn:hover,
.time-sort-btn.active {
  color: #0089FA;
  background: #E8F3FF;
}

.ops-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.ops-cell .el-button {
  flex-shrink: 0;
  padding: 0;
}

.ops-cell .el-button + .el-button {
  margin-left: 0;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
  padding-top: 14px;
}

@media screen and (max-width: 1400px) {
  .filter-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
