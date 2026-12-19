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

// 字符数：1个汉字（含全角字符）按2个字符计算，其余按1个字符计算
// 淘宝 schema 中的「字节（byte）」限制实际也按此规则计数
export const charLength = (value) => {
    let length = 0
    for (const char of String(value ?? '')) {
        length += /[^\x00-\xff]/.test(char) ? 2 : 1
    }
    return length
}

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
    if (charLength(form.outerId) > SKU_FIELD_RULES.outerId.maxBytes) {
        return { ok: false, msg: '商家编码最多' + SKU_FIELD_RULES.outerId.maxBytes + '字节' }
    }
    if (charLength(form.barcode) > SKU_FIELD_RULES.barcode.maxBytes) {
        return { ok: false, msg: '商品条形码最多' + SKU_FIELD_RULES.barcode.maxBytes + '字节' }
    }
    const skuTitle = String(form.skuTitle || '').trim()
    if (skuTitle && (charLength(skuTitle) < SKU_FIELD_RULES.skuTitle.minChars
        || charLength(skuTitle) > SKU_FIELD_RULES.skuTitle.maxChars)) {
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
// selections 的每项支持字符串（历史结构）或对象 { uid, name, vid, custom, img, remark, groupKey, groupName }
// uid 为已选值的稳定标识，修改属性值名称时保持不变，用于销售规格行复用已填数据
export const buildCombos = (selections = {}) => {
    const pickValue = (value) => {
        if (value && typeof value === 'object') {
            const name = String(value.name ?? value.propValue ?? '').trim()
            if (!name) {
                return null
            }
            return {
                propValue: name,
                uid: value.uid || '',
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
            ? { propValue: name, uid: '', vid: '', custom: false, img: '', remark: '', groupKey: '', groupName: '' }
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

/* ==========================================================================
 * 销售规格字段（schema 驱动）
 *
 * 页面「销售规格」表格的列顺序/文案/控件/选项/校验规则/依赖可见性全部来自接口返回的 skuFields，
 * 后端需把 schema.xml 里 <fields> 的声明（规则、选项）与 <complex-values> 的值合并成扁平字段返回。
 * 接口未返回时用 DEFAULT_SKU_FIELDS 兜底，与改造前写死的列完全一致。
 * ======================================================================== */

// 与淘宝后台字段一一对应的旧提交字段名：老后端未升级时仍按这些字段名读，升级后直接用 fields
export const FIELD_LEGACY_KEYS = {
    skuPrice: 'price',
    skuStock: 'quantity',
    skuQuality: 'skuQuality',
    skuTitle: 'skuTitle',
    skuDeliveryTime: 'deliveryTime',
    skuOuterId: 'outerId',
    skuBarcode: 'barcode'
}

// 支持「批量填写」的字段（价格/库存这类需要一次填满全部SKU行的字段）
const BATCH_FILL_FIELD_IDS = ['skuPrice', 'skuStock']

// schema 返回但不需要在表格展示的字段（skuId 为系统字段，新增SKU时无需填写）
const IGNORED_FIELD_IDS = ['skuid', 'sku_id']

// 字段可见性依赖：schema 中该字段可能只声明了 required 的 depend，按产品要求 depend 不成立时隐藏整列
const FIELD_VISIBLE_DEPENDS = {
    skuDeliveryTime: {
        operator: 'and',
        conditions: [{ fieldId: 'deliveryTimeSetBySku', symbol: '==', value: '1' }]
    }
}

const DEFAULT_FIELD_MIN_WIDTH = { number: 150, select: 130, radio: 200, input: 140, textarea: 220, image: 140 }

// schema 的 type/control 到页面控件的映射：singleCheck 统一用下拉，值少也不会占宽
const CONTROL_ALIAS = {
    input: 'input',
    number: 'number',
    select: 'select',
    singlecheck: 'select',
    radio: 'radio',
    textarea: 'textarea',
    image: 'image',
    url: 'image'
}

// 空规则：字段没有对应规则时保持 null，避免把「没有限制」误当成 0
const EMPTY_FIELD_RULES = {
    min: null,
    max: null,
    minExclusive: false,
    maxExclusive: false,
    precision: null,
    maxBytes: null,
    minBytes: null,
    maxChars: null,
    minChars: null
}

const toNumberOrNull = (value) => (value === null || value === undefined || value === '' ? null : Number(value))

// 兼容两种返回：已归一化的 rules 对象，或 schema 原始规则数组 [{name,value,exProperty,unit}]
export const normalizeFieldRules = (raw) => {
    const rules = { ...EMPTY_FIELD_RULES }
    if (!raw) {
        return rules
    }
    if (!Array.isArray(raw)) {
        rules.min = toNumberOrNull(raw.min)
        rules.max = toNumberOrNull(raw.max)
        rules.minExclusive = !!raw.minExclusive
        rules.maxExclusive = !!raw.maxExclusive
        rules.precision = toNumberOrNull(raw.precision)
        rules.maxBytes = toNumberOrNull(raw.maxBytes)
        rules.minBytes = toNumberOrNull(raw.minBytes)
        rules.maxChars = toNumberOrNull(raw.maxChars)
        rules.minChars = toNumberOrNull(raw.minChars)
        return rules
    }
    raw.forEach(rule => {
        const name = rule.name || ''
        // exProperty="not include" 表示开区间；unit="byte" 表示按字节限制
        const exclusive = String(rule.exProperty || '').indexOf('not include') !== -1
        const byByte = rule.unit === 'byte'
        if (name === 'maxValueRule') {
            rules.max = toNumberOrNull(rule.value)
            rules.maxExclusive = exclusive
        } else if (name === 'minValueRule') {
            rules.min = toNumberOrNull(rule.value)
            rules.minExclusive = exclusive
        } else if (name === 'maxLengthRule') {
            if (byByte) {
                rules.maxBytes = toNumberOrNull(rule.value)
            } else {
                rules.maxChars = toNumberOrNull(rule.value)
            }
        } else if (name === 'minLengthRule') {
            if (byByte) {
                rules.minBytes = toNumberOrNull(rule.value)
            } else {
                rules.minChars = toNumberOrNull(rule.value)
            }
        }
    })
    return rules
}

// 选项兼容 {label,value}、{displayName,value}、纯字符串三种返回
const normalizeFieldOptions = (raw) => {
    if (!Array.isArray(raw)) {
        return []
    }
    return raw.map(option => {
        if (typeof option === 'string' || typeof option === 'number') {
            return { label: String(option), value: String(option), disabled: false }
        }
        const value = option.value === undefined ? option.id : option.value
        const label = option.label === undefined ? option.displayName : option.label
        return {
            label: String(label === undefined || label === null ? value : label),
            value: String(value === undefined || value === null ? '' : value),
            disabled: !!(option.disabled || option.readonly || option.readOnly)
        }
    }).filter(option => option.value !== '')
}

// 依赖表达式：{ operator: 'and'|'or', conditions: [{ fieldId, symbol, value }] }
const normalizeDependExpress = (raw) => {
    if (!raw) {
        return null
    }
    const conditions = (Array.isArray(raw.conditions) ? raw.conditions : []).map(cond => ({
        fieldId: cond.fieldId || cond.id || '',
        symbol: cond.symbol || cond.operator || '==',
        value: cond.value === undefined || cond.value === null ? '' : String(cond.value)
    })).filter(cond => cond.fieldId)
    if (!conditions.length) {
        return null
    }
    return { operator: String(raw.operator || 'and').toLowerCase(), conditions }
}

// 求值依赖表达式：任一依赖字段在当前商品里没有值（批量场景常见）时返回 null，由调用方按默认值处理
export const evalDepend = (depend, context = {}) => {
    if (!depend || !depend.conditions.length) {
        return null
    }
    const results = depend.conditions.map(cond => {
        if (!Object.prototype.hasOwnProperty.call(context, cond.fieldId)) {
            return null
        }
        const actual = String(context[cond.fieldId] === null || context[cond.fieldId] === undefined
            ? ''
            : context[cond.fieldId])
        const expected = cond.value
        switch (cond.symbol) {
            case '!=':
                return actual !== expected
            case '>':
                return actual !== '' && Number(actual) > Number(expected)
            case '>=':
                return actual !== '' && Number(actual) >= Number(expected)
            case '<':
                return actual !== '' && Number(actual) < Number(expected)
            case '<=':
                return actual !== '' && Number(actual) <= Number(expected)
            case 'in':
                return expected.split(',').map(item => item.trim()).indexOf(actual) !== -1
            default:
                return actual === expected
        }
    })
    if (results.some(result => result === null)) {
        return null
    }
    return depend.operator === 'or' ? results.some(Boolean) : results.every(Boolean)
}

// 字段依赖兼容两种结构：{ visible, required } 或单个依赖表达式（视为 required）
const normalizeFieldDepend = (raw, fieldId) => {
    const rawObj = raw && typeof raw === 'object' ? raw : {}
    const depend = {
        visible: normalizeDependExpress(rawObj.visible),
        required: normalizeDependExpress(rawObj.required)
    }
    if (!depend.visible && !depend.required && !rawObj.visible && !rawObj.required) {
        depend.required = normalizeDependExpress(raw)
    }
    const visibleDepend = FIELD_VISIBLE_DEPENDS[fieldId]
    if (visibleDepend) {
        if (!depend.visible) {
            depend.visible = visibleDepend
        }
        if (!depend.required) {
            depend.required = visibleDepend
        }
    }
    return depend.visible || depend.required ? depend : null
}

const normalizeFieldTips = (raw) => {
    if (!raw) {
        return []
    }
    const list = Array.isArray(raw) ? raw : [raw]
    return list
        .map(item => (typeof item === 'string' ? item : String((item && (item.html || item.text)) || '')))
        .filter(Boolean)
}

export const normalizeSkuField = (field = {}) => {
    const id = field.id || field.fieldId || ''
    const rules = normalizeFieldRules(field.rules)
    const type = String(field.control || field.type || 'input').toLowerCase()
    let control = CONTROL_ALIAS[type] || 'input'
    // 未显式声明控件时，带数值区间的输入框按数字框渲染
    if (control === 'input' && (rules.min !== null || rules.max !== null)) {
        control = 'number'
    }
    if (control === 'input' && String(field.valueType || '') === 'url') {
        control = 'image'
    }
    // 图片类字段（如SKU搜索主图）即使后端未声明 image 控件，也按图片上传渲染
    if (control === 'input' && (/主图/.test(field.name || '') || /image/i.test(id))) {
        control = 'image'
    }
    return {
        id,
        name: field.name || id,
        control,
        editable: field.editable === undefined ? true : !!field.editable,
        required: !!field.required,
        defaultValue: field.defaultValue === undefined ? null : field.defaultValue,
        batchFill: field.batchFill === undefined ? BATCH_FILL_FIELD_IDS.indexOf(id) !== -1 : !!field.batchFill,
        legacyKey: field.legacyKey || FIELD_LEGACY_KEYS[id] || '',
        minWidth: field.minWidth || DEFAULT_FIELD_MIN_WIDTH[control] || 140,
        placeholder: field.placeholder || '',
        rules,
        options: normalizeFieldOptions(field.options),
        depend: normalizeFieldDepend(field.depend, id),
        tips: normalizeFieldTips(field.tips || field.tip)
    }
}

export const normalizeSkuFields = (fields) => (Array.isArray(fields) ? fields : [])
    .filter(field => field && (field.id || field.fieldId))
    .map(normalizeSkuField)
    .filter(field => IGNORED_FIELD_IDS.indexOf(String(field.id).toLowerCase()) === -1)

export const normalizeDependField = (dep = {}) => ({
    id: dep.id || dep.fieldId || '',
    name: dep.name || dep.id || '',
    control: CONTROL_ALIAS[String(dep.control || dep.type || 'select').toLowerCase()] || 'select',
    editable: !!dep.editable,
    value: dep.value === undefined || dep.value === null ? '' : String(dep.value),
    consistent: dep.consistent === undefined ? true : !!dep.consistent,
    options: normalizeFieldOptions(dep.options),
    distribution: dep.distribution && typeof dep.distribution === 'object' ? dep.distribution : {}
})

export const normalizeDependFields = (deps) => (Array.isArray(deps) ? deps : [])
    .filter(dep => dep && (dep.id || dep.fieldId))
    .map(normalizeDependField)

// 依赖字段在批量商品里的分布文案，如「是 74 个商品 / 否 23 个商品」
export const dependDistributionText = (dep) => {
    const entries = Object.entries(dep.distribution || {})
    if (!entries.length) {
        return '各商品取值不同'
    }
    return entries.map(([value, count]) => {
        const option = (dep.options || []).find(item => item.value === String(value))
        return (option ? option.label : value) + ' ' + count + ' 个商品'
    }).join(' / ')
}

// 依赖求值后的最终字段：visible/required 已按依赖字段的聚合值算好
export const resolveSkuField = (field, context = {}) => {
    const visible = evalDepend(field.depend && field.depend.visible, context)
    const required = evalDepend(field.depend && field.depend.required, context)
    return {
        ...field,
        visible: visible === null ? true : visible,
        required: required === null ? !!field.required : required
    }
}

export const isBatchFillable = (field) => !!field.batchFill

const isEmptyFieldValue = (value) => value === '' || value === null || value === undefined

// 按字段描述校验：必填、数值区间/开闭区间/小数位、字符数与字节数
export const validateSkuFields = (values = {}, fields = []) => {
    for (const field of fields) {
        if (field.visible === false) {
            continue
        }
        const value = values[field.id]
        if (isEmptyFieldValue(value)) {
            if (field.required) {
                return { ok: false, fieldId: field.id, msg: '请填写「' + field.name + '」' }
            }
            continue
        }
        const rules = field.rules || {}
        const text = String(value).trim()
        if (field.control === 'number') {
            const num = Number(text)
            if (text === '' || !Number.isFinite(num)) {
                return { ok: false, fieldId: field.id, msg: '「' + field.name + '」请填写数字' }
            }
            if (rules.min !== null && rules.min !== undefined
                && (rules.minExclusive ? num <= rules.min : num < rules.min)) {
                return { ok: false, fieldId: field.id, msg: '「' + field.name + '」需' + (rules.minExclusive ? '大于 ' : '不小于 ') + rules.min }
            }
            if (rules.max !== null && rules.max !== undefined
                && (rules.maxExclusive ? num >= rules.max : num > rules.max)) {
                return { ok: false, fieldId: field.id, msg: '「' + field.name + '」需' + (rules.maxExclusive ? '小于 ' : '不大于 ') + rules.max }
            }
            const digits = text.indexOf('.') === -1 ? 0 : text.split('.')[1].length
            if (rules.precision !== null && rules.precision !== undefined && digits > rules.precision) {
                return { ok: false, fieldId: field.id, msg: '「' + field.name + '」最多' + rules.precision + '位小数' }
            }
            continue
        }
        if (rules.maxChars !== null && rules.maxChars !== undefined && charLength(text) > rules.maxChars) {
            return { ok: false, fieldId: field.id, msg: '「' + field.name + '」最多' + rules.maxChars + '个字符' }
        }
        if (rules.minChars !== null && rules.minChars !== undefined && charLength(text) < rules.minChars) {
            return { ok: false, fieldId: field.id, msg: '「' + field.name + '」至少' + rules.minChars + '个字符' }
        }
        if (rules.maxBytes !== null && rules.maxBytes !== undefined && charLength(text) > rules.maxBytes) {
            return { ok: false, fieldId: field.id, msg: '「' + field.name + '」最多' + rules.maxBytes + '字节' }
        }
        if (rules.minBytes !== null && rules.minBytes !== undefined && charLength(text) < rules.minBytes) {
            return { ok: false, fieldId: field.id, msg: '「' + field.name + '」至少' + rules.minBytes + '字节' }
        }
    }
    return { ok: true }
}

// 接口未返回 skuFields 时的兜底字段：与改造前页面写死的列、控件、校验规则保持一致
export const DEFAULT_SKU_FIELDS = [
    {
        id: 'skuPrice',
        name: '价格（元）',
        control: 'number',
        editable: true,
        required: true,
        defaultValue: null,
        batchFill: true,
        legacyKey: 'price',
        minWidth: 150,
        placeholder: '',
        rules: { min: 0, minExclusive: true, max: 10000000, maxExclusive: true, precision: 2 },
        options: [],
        depend: null,
        tips: []
    },
    {
        id: 'skuStock',
        name: '数量（件）',
        control: 'number',
        editable: true,
        required: true,
        defaultValue: null,
        batchFill: true,
        legacyKey: 'quantity',
        minWidth: 150,
        placeholder: '',
        rules: { min: 0, precision: 0, max: 999999999 },
        options: [],
        depend: null,
        tips: []
    },
    {
        id: 'skuQuality',
        name: 'SKU分类',
        control: 'select',
        editable: true,
        required: false,
        defaultValue: 'mainSku',
        batchFill: false,
        legacyKey: 'skuQuality',
        minWidth: 130,
        placeholder: '',
        rules: {},
        options: SKU_QUALITY_OPTIONS.map(option => ({ ...option, disabled: false })),
        depend: null,
        tips: []
    },
    {
        id: 'skuTitle',
        name: 'SKU搜索标题',
        control: 'input',
        editable: true,
        required: false,
        defaultValue: '',
        batchFill: false,
        legacyKey: 'skuTitle',
        minWidth: 200,
        placeholder: '选填，20~30个字符',
        rules: { minChars: 20, maxChars: 30 },
        options: [],
        depend: null,
        tips: []
    },
    {
        id: 'skuDeliveryTime',
        name: '发货时间',
        control: 'select',
        editable: true,
        required: false,
        defaultValue: null,
        batchFill: false,
        legacyKey: 'deliveryTime',
        minWidth: 120,
        placeholder: '选填',
        rules: {},
        options: DELIVERY_TIME_OPTIONS.map(day => ({ label: day + '天', value: day, disabled: false })),
        // 只有「按宝贝规格设置发货时间」为「是」时才展示并按SKU填写
        depend: {
            visible: FIELD_VISIBLE_DEPENDS.skuDeliveryTime,
            required: FIELD_VISIBLE_DEPENDS.skuDeliveryTime
        },
        tips: []
    },
    {
        id: 'skuOuterId',
        name: '商家编码',
        control: 'input',
        editable: true,
        required: false,
        defaultValue: '',
        batchFill: false,
        legacyKey: 'outerId',
        minWidth: 140,
        placeholder: '选填',
        rules: { maxBytes: 64 },
        options: [],
        depend: null,
        tips: []
    },
    {
        id: 'skuBarcode',
        name: '条形码',
        control: 'input',
        editable: true,
        required: false,
        defaultValue: '',
        batchFill: false,
        legacyKey: 'barcode',
        minWidth: 140,
        placeholder: '选填',
        rules: { maxBytes: 32 },
        options: [],
        depend: null,
        tips: []
    }
]
