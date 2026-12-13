import request from '@/utils/request'

// 图片空间 - 分类列表（对应 taobao.picture.category.get）
export const getPictureCategories = (params) => request({
    url: '/api/v1/picture/categories',
    method: 'get',
    params
})

// 图片空间 - 图片分页列表（对应 taobao.picture.pictures.get）
export const getPicturePictures = (params) => request({
    url: '/api/v1/picture/pictures',
    method: 'get',
    params
})
