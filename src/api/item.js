import request from '@/utils/request'

// 商品列表（状态页签 + 多条件筛选 + 分页 + 排序）
export function getItemList(data) {
    return request({
        url: '/api/v1/item/list',
        method: 'post',
        data
    })
}

// 更新数据：从淘宝同步最新商品数据
export function refreshItems() {
    return request({
        url: '/api/v1/item/refresh',
        method: 'post',
        data: {}
    })
}

// 批量上架 / 下架
export function batchListDelist(data) {
    return request({
        url: '/api/v1/item/batch-list-delist',
        method: 'post',
        data
    })
}

// 运费模板列表（高级搜索筛选用）
export function getPostageTemplates() {
    return request({
        url: '/api/v1/item/postage-templates',
        method: 'post',
        data: {}
    })
}

// 通知后端刷新运费模板（重新从淘宝同步模板数据）
export function refreshPostageTemplates() {
    return request({
        url: '/api/v1/item/postage-templates/refresh',
        method: 'post',
        data: {}
    })
}

// 店铺分类（复用现有接口）
export function getSellerCats() {
    return request({
        url: '/api/item/sellercats-list-get',
        method: 'post',
        data: { with_root: 1, v: 1 }
    })
}
