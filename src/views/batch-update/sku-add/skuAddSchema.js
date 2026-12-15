/**
 * 批量增加SKU：字段规则与工具函数
 *
 * 说明：新增SKU的销售属性选项（销售属性名/属性值）必须按商品实时读取 schema 获取，
 * 不能在前端静态定义，否则不同商品的 pid/vid 会被误用。
 * 这里只保留 schema.xml 中与 SKU 字段相关的通用规则（价格/库存/编码/条码/标题/发货时间），
 * 接口返回规则时以接口返回为准。
 */

export const SKU_FIELD_RULES = {
    price: { required: true, min: 0, minExclusive: true, max: 10000000, maxExclusive: true, precision: 2 },
    quantity: { required: true, integer: true, min: 0 },
    outerId: { maxBytes: 64 },
    barcode: { maxBytes: 32 },
    skuTitle: { minChars: 20, maxChars: 30 },
    deliveryTime: { required: false }
}

// SKU分类（schema skuQuality，默认单品）
export const SKU_QUALITY_OPTIONS = [
    { value: 'mainSku', label: '单品' },
    { value: 'multipleMainSku', label: '套餐' },
    { value: 'isCustomization', label: '定制' },
    { value: 'notMainSkuCombine', label: '搭配/配件/赠品/样品' },
    { value: 'unsaleableItem', label: '信息说明' }
]

// 发货时间（schema skuDeliveryTime：1~15 天）
export const DELIVERY_TIME_OPTIONS = Array.from({ length: 15 }, (_, index) => String(index + 1))

// ========== 颜色类销售属性按色系分组 ==========
// 接口只返回属性值名称，前端按淘宝后台「颜色分类」的色系归类，便于弹窗里查找
const COLOR_PROP_PATTERN = /颜色|色彩|color/i

// 色系顺序与淘宝后台一致，color 为左侧色系列表的代表色
const COLOR_FAMILY_ORDER = [
    { label: '白色系', color: '#FFFFFF' },
    { label: '灰色系', color: '#9E9E9E' },
    { label: '黑色系', color: '#000000' },
    { label: '红色系', color: '#E60012' },
    { label: '黄色系', color: '#FFD900' },
    { label: '绿色系', color: '#1FA02E' },
    { label: '蓝色系', color: '#0055C4' },
    { label: '紫色系', color: '#8B16A9' },
    { label: '棕色系', color: '#8B572A' },
    {
        label: '花色系',
        color: 'linear-gradient(135deg, #E60012 0%, #FFD900 35%, #1FA02E 65%, #0055C4 100%)'
    },
    { label: '透明系', color: '#F2F6FC' }
]

// 每个色值自带色卡颜色，同一色系内的颜色也能区分开；命中最长的关键词优先
const COLOR_VALUE_RULES = [
    { family: '白色系', color: '#FFFFFF', keywords: ['白', '纯白'] },
    { family: '白色系', color: '#F7F3E8', keywords: ['米白', '本白', '象牙白'] },
    { family: '白色系', color: '#FFFDF5', keywords: ['乳白', '奶白'] },
    { family: '白色系', color: '#FBFBFB', keywords: ['雪白'] },
    { family: '白色系', color: '#F5F0E9', keywords: ['珍珠白', '奶油白'] },
    { family: '白色系', color: '#E8EAED', keywords: ['灰白', '银白'] },
    { family: '灰色系', color: '#9E9E9E', keywords: ['灰', '中灰'] },
    { family: '灰色系', color: '#D6D6D6', keywords: ['浅灰', '淡灰'] },
    { family: '灰色系', color: '#5C5C5C', keywords: ['深灰', '暗灰'] },
    { family: '灰色系', color: '#C6CBD1', keywords: ['银灰', '银色', '银'] },
    { family: '灰色系', color: '#A9A19A', keywords: ['麻灰'] },
    { family: '灰色系', color: '#8A8F94', keywords: ['烟灰', '雾灰'] },
    { family: '黑色系', color: '#000000', keywords: ['黑'] },
    { family: '黑色系', color: '#1C1C1C', keywords: ['碳黑', '炭黑'] },
    { family: '黑色系', color: '#0D0D0D', keywords: ['墨黑', '乌黑', '纯黑'] },
    { family: '红色系', color: '#E60012', keywords: ['红'] },
    { family: '红色系', color: '#D9001B', keywords: ['大红', '正红'] },
    { family: '红色系', color: '#8C1C13', keywords: ['酒红', '勃艮第红'] },
    { family: '红色系', color: '#7B241C', keywords: ['枣红'] },
    { family: '红色系', color: '#B33A2B', keywords: ['砖红'] },
    { family: '红色系', color: '#E4007F', keywords: ['玫红', '玫粉', '玫瑰红'] },
    { family: '红色系', color: '#FFB3C6', keywords: ['粉红', '樱花粉', '樱花'] },
    { family: '红色系', color: '#F7C5CC', keywords: ['粉色', '浅粉', '藕粉', '藕色', '粉'] },
    { family: '红色系', color: '#FF6F61', keywords: ['西瓜红'] },
    { family: '红色系', color: '#F26522', keywords: ['桔红', '橘红', '桔色', '橘色'] },
    { family: '红色系', color: '#B52B79', keywords: ['紫红', '玫紫红'] },
    { family: '红色系', color: '#E8A0A0', keywords: ['藕荷', '豆沙红'] },
    { family: '黄色系', color: '#FFD900', keywords: ['黄'] },
    { family: '黄色系', color: '#F2E3B3', keywords: ['米黄', '奶油黄'] },
    { family: '黄色系', color: '#D9A300', keywords: ['姜黄', '芥末黄'] },
    { family: '黄色系', color: '#FFF3A6', keywords: ['鹅黄', '浅黄', '淡黄'] },
    { family: '黄色系', color: '#EAF200', keywords: ['柠檬黄', '荧光黄'] },
    { family: '黄色系', color: '#F2D08A', keywords: ['杏黄', '香槟', '香槟色', '香槟金'] },
    { family: '黄色系', color: '#FF7F00', keywords: ['橙色', '橙', '橘黄'] },
    { family: '黄色系', color: '#D4AF37', keywords: ['金色', '金', '土豪金'] },
    { family: '绿色系', color: '#1FA02E', keywords: ['绿'] },
    { family: '绿色系', color: '#0B4B2E', keywords: ['墨绿', '深绿', '暗绿'] },
    { family: '绿色系', color: '#4B5320', keywords: ['军绿', '橄榄绿'] },
    { family: '绿色系', color: '#7CB342', keywords: ['草绿', '果绿'] },
    { family: '绿色系', color: '#A4C639', keywords: ['豆绿', '黄绿'] },
    { family: '绿色系', color: '#A8E4C0', keywords: ['薄荷绿', '浅绿', '淡绿'] },
    { family: '绿色系', color: '#2AAFA0', keywords: ['青色', '青绿', '青'] },
    { family: '蓝色系', color: '#0055C4', keywords: ['蓝'] },
    { family: '蓝色系', color: '#1B4FA0', keywords: ['宝蓝', '宝石蓝'] },
    { family: '蓝色系', color: '#2B3A55', keywords: ['藏蓝', '藏蓝色', '藏青', '藏青色', '深蓝'] },
    { family: '蓝色系', color: '#87CEEB', keywords: ['天蓝', '天空蓝'] },
    { family: '蓝色系', color: '#2E9BD6', keywords: ['湖蓝', '孔雀蓝'] },
    { family: '蓝色系', color: '#3F5C8A', keywords: ['牛仔蓝'] },
    { family: '蓝色系', color: '#A9CCE8', keywords: ['浅蓝', '淡蓝', '粉蓝'] },
    { family: '紫色系', color: '#8B16A9', keywords: ['紫'] },
    { family: '紫色系', color: '#C3A6D6', keywords: ['浅紫', '淡紫', '薰衣草紫'] },
    { family: '紫色系', color: '#4B1E5A', keywords: ['深紫', '暗紫'] },
    { family: '紫色系', color: '#B39DDB', keywords: ['香芋紫'] },
    { family: '紫色系', color: '#9C1F7A', keywords: ['玫紫'] },
    { family: '紫色系', color: '#5B2C6F', keywords: ['葡萄紫'] },
    { family: '棕色系', color: '#8B572A', keywords: ['棕'] },
    { family: '棕色系', color: '#6F4E37', keywords: ['咖啡', '咖啡色'] },
    { family: '棕色系', color: '#C3B091', keywords: ['卡其', '卡其色'] },
    { family: '棕色系', color: '#C19A6B', keywords: ['驼色', '驼'] },
    { family: '棕色系', color: '#6B4423', keywords: ['褐色', '褐'] },
    { family: '棕色系', color: '#A0522D', keywords: ['焦糖', '焦糖色'] },
    { family: '棕色系', color: '#E8C4A0', keywords: ['杏色', '杏'] },
    { family: '棕色系', color: '#7B3F00', keywords: ['栗色', '栗'] },
    { family: '棕色系', color: '#C8A892', keywords: ['奶茶', '奶茶色', '奶咖'] },
    {
        family: '花色系',
        color: 'linear-gradient(135deg, #E60012 0%, #FFD900 35%, #1FA02E 65%, #0055C4 100%)',
        keywords: ['花色', '印花', '碎花', '条纹', '格子', '迷彩', '图案', '渐变', '卡通', '豹纹', '撞色', '彩色', '混色', '多色']
    },
    { family: '透明系', color: '#F2F6FC', keywords: ['透明', '无色', '半透明'] }
]

// 认不出的颜色统一归到花色系，保证每个色值都有明确色系
const FALLBACK_COLOR_RULE = { family: '花色系', color: '#DCDFE6' }

// 属性名是否为颜色类（如「颜色分类」「颜色」），只有颜色类才分组
export const isColorProp = (propName = '') => COLOR_PROP_PATTERN.test(String(propName))

const classifyColor = (name) => {
    const text = String(name || '')
    let matched = FALLBACK_COLOR_RULE
    let matchedLength = 0
    COLOR_VALUE_RULES.forEach(rule => {
        rule.keywords.forEach(keyword => {
            if (keyword.length > matchedLength && text.includes(keyword)) {
                matched = rule
                matchedLength = keyword.length
            }
        })
    })
    return matched
}

// 按色系给颜色属性值分组，每个色值带上自己的色卡颜色
export const groupColorOptions = (values = []) => {
    const buckets = new Map()
    values.forEach(value => {
        const rule = classifyColor(value.name)
        if (!buckets.has(rule.family)) {
            buckets.set(rule.family, [])
        }
        buckets.get(rule.family).push({ ...value, color: rule.color })
    })
    const groups = []
    COLOR_FAMILY_ORDER.forEach(rule => {
        if (buckets.has(rule.label)) {
            groups.push({ label: rule.label, color: rule.color, options: buckets.get(rule.label) })
            buckets.delete(rule.label)
        }
    })
    return groups
}

// 按 UTF-8 计算字节数（schema 中商家编码/条形码按 byte 限制）
export const byteLength = (value) => new TextEncoder().encode(String(value ?? '')).length

// 价格是否合法：大于0、小于10000000、最多两位小数
const isPriceValid = (value) => {
    const text = String(value ?? '').trim()
    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
        return false
    }
    const price = Number(text)
    return price > 0 && price < 10000000
}

// 新增SKU参数校验（价格/库存/商家编码/条形码/SKU搜索标题）
export const validateSkuForm = (form = {}) => {
    if (!isPriceValid(form.price)) {
        return { ok: false, msg: '请填写正确的SKU价格（大于0，最多两位小数）' }
    }
    const quantity = Number(form.quantity)
    if (form.quantity === '' || form.quantity === null || form.quantity === undefined
        || !Number.isInteger(quantity) || quantity < 0) {
        return { ok: false, msg: '请填写正确的SKU库存（不小于0的整数）' }
    }
    if (byteLength(form.outerId) > SKU_FIELD_RULES.outerId.maxBytes) {
        return { ok: false, msg: '商家编码最多' + SKU_FIELD_RULES.outerId.maxBytes + '字节' }
    }
    if (byteLength(form.barcode) > SKU_FIELD_RULES.barcode.maxBytes) {
        return { ok: false, msg: '商品条形码最多' + SKU_FIELD_RULES.barcode.maxBytes + '字节' }
    }
    const skuTitle = String(form.skuTitle || '').trim()
    if (skuTitle && (skuTitle.length < SKU_FIELD_RULES.skuTitle.minChars
        || skuTitle.length > SKU_FIELD_RULES.skuTitle.maxChars)) {
        return {
            ok: false,
            msg: 'SKU搜索标题需' + SKU_FIELD_RULES.skuTitle.minChars + '~' + SKU_FIELD_RULES.skuTitle.maxChars + '个字符'
        }
    }
    return { ok: true }
}

// 解析 properties_name（pid:vid:销售属性名:销售属性值;...）为逐行属性值
export const parsePropertiesText = (propertiesName) => {
    if (!propertiesName) {
        return []
    }
    return String(propertiesName).split(';').map(segment => {
        const parts = segment.split(':')
        if (parts.length < 4) {
            return null
        }
        return { propName: parts[2], propValue: parts.slice(3).join(':') }
    }).filter(Boolean)
}

// 销售规格组合唯一键（按属性名排序，忽略属性顺序差异）
export const comboKey = (values = []) => values
    .map(item => item.propName + ':' + item.propValue)
    .sort()
    .join(';')

// 组合展示文案，与后端 propertiesName 展示保持一致
export const comboText = (values = []) => values
    .map(item => item.propName + ':' + item.propValue)
    .join(';')

// 各属性选中值 → 笛卡尔积组合
// selections 的每项支持字符串（历史结构）或对象 { name, vid, custom, img, remark, groupKey, groupName }
export const buildCombos = (selections = {}) => {
    const pickValue = (value) => {
        if (value && typeof value === 'object') {
            const name = String(value.name ?? value.propValue ?? '').trim()
            if (!name) {
                return null
            }
            return {
                propValue: name,
                vid: value.vid || '',
                custom: !!value.custom,
                img: value.img || '',
                remark: String(value.remark || '').trim(),
                groupKey: value.groupKey || '',
                groupName: value.groupName || ''
            }
        }
        const name = String(value ?? '').trim()
        return name
            ? { propValue: name, vid: '', custom: false, img: '', remark: '', groupKey: '', groupName: '' }
            : null
    }
    const dimensions = Object.entries(selections)
        .map(([propName, values]) => ({
            propName,
            values: (values || []).map(pickValue).filter(Boolean)
        }))
        .filter(item => item.values.length)
    if (!dimensions.length) {
        return []
    }
    return dimensions.reduce((result, dimension) => {
        const next = []
        result.forEach(combo => {
            dimension.values.forEach(value => {
                next.push([...combo, { propName: dimension.propName, ...value }])
            })
        })
        return next
    }, [[]])
}
