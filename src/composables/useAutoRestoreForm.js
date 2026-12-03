import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

// 批量修改「修改完成后延迟自动恢复原值」的共用逻辑（批量改标题、批量改库存等页面）
const RESTORE_UNIT_MINUTES = { minute: 1, hour: 60, day: 1440 }
const RESTORE_UNIT_TEXT = { minute: '分钟', hour: '小时', day: '天' }
const MAX_RESTORE_MINUTES = 43200 // 30 天
// 循环周期对应分钟数：不重复/每天/每周/工作日/周末
const CYCLE_MINUTES = { 0: 0, 1: 1440, 2: 10080, 3: 1440, 4: 1440 }

/**
 * @param {Object} executeForm 执行方式表单（需要 executeMode、repeat）
 */
export function useAutoRestoreForm(executeForm) {
    const restoreForm = reactive({
        enabled: false,
        delayValue: 12,
        delayUnit: 'hour'
    })

    const restoreDelayMinutes = computed(() => restoreForm.delayValue * RESTORE_UNIT_MINUTES[restoreForm.delayUnit])
    const delayMax = computed(() => Math.floor(MAX_RESTORE_MINUTES / RESTORE_UNIT_MINUTES[restoreForm.delayUnit]))

    // 切换单位时保持总时长不变
    watch(() => restoreForm.delayUnit, (unit, oldUnit) => {
        const minutes = restoreForm.delayValue * RESTORE_UNIT_MINUTES[oldUnit]
        restoreForm.delayValue = Math.min(delayMax.value, Math.max(1, Math.round(minutes / RESTORE_UNIT_MINUTES[unit])))
    })

    const restoreDelayText = () => restoreForm.delayValue + RESTORE_UNIT_TEXT[restoreForm.delayUnit]

    // 校验自动恢复设置
    const checkRestoreSetting = () => {
        if (!restoreForm.enabled) {
            return true
        }
        const minutes = restoreDelayMinutes.value
        if (minutes < 1 || minutes > MAX_RESTORE_MINUTES) {
            ElMessage.error('恢复延迟需在 1 分钟到 30 天之间')
            return false
        }
        if (executeForm.executeMode === 'scheduled') {
            const cycleMinutes = CYCLE_MINUTES[executeForm.repeat] || 0
            if (cycleMinutes > 0 && minutes >= cycleMinutes) {
                ElMessage.error('恢复延迟必须小于重复周期（每天/工作日/周末 < 24 小时，每周 < 7 天）')
                return false
            }
        }
        return true
    }

    // 提交给后端的恢复相关字段
    const buildRestoreFields = () => {
        if (!restoreForm.enabled) {
            return { autoRestore: false }
        }
        return { autoRestore: true, restoreDelayMinutes: restoreDelayMinutes.value }
    }

    // 待恢复倒计时
    const now = ref(Date.now())
    let countdownTimer = null

    const startCountdownTimer = () => {
        if (countdownTimer) return
        now.value = Date.now()
        countdownTimer = setInterval(() => {
            now.value = Date.now()
        }, 1000)
    }

    const stopCountdownTimer = () => {
        if (countdownTimer) {
            clearInterval(countdownTimer)
            countdownTimer = null
        }
    }

    const restoreRemainingText = (timeStr) => {
        if (!timeStr) return ''
        const target = new Date(timeStr.replace(/-/g, '/')).getTime()
        if (isNaN(target)) return ''
        const diff = target - now.value
        if (diff <= 0) return '即将执行'
        const totalMinutes = Math.floor(diff / 60000)
        const days = Math.floor(totalMinutes / 1440)
        const hours = Math.floor((totalMinutes % 1440) / 60)
        const minutes = totalMinutes % 60
        if (days > 0) return '剩余' + days + '天' + hours + '小时'
        if (hours > 0) return '剩余' + hours + '小时' + minutes + '分钟'
        return '剩余' + Math.max(minutes, 1) + '分钟'
    }

    return {
        restoreForm,
        delayMax,
        restoreDelayText,
        checkRestoreSetting,
        buildRestoreFields,
        startCountdownTimer,
        stopCountdownTimer,
        restoreRemainingText
    }
}
