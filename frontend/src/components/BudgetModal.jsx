/**
 * ============================================================================
 * BudgetModal.jsx — Modal Thiết lập / Chỉnh sửa kế hoạch ngân sách (Tháng / Tuần)
 * ============================================================================
 * Hỗ trợ:
 *  - Đặt hạn mức theo Tháng (`period === 'monthly'`) hoặc theo Tuần (`period === 'weekly'`).
 *  - Tùy chọn "Tự động lặp lại hằng tháng / hằng tuần" để kỳ sau tự động tạo ngân sách
 *    (ví dụ tiền trọ 1.800.000 đ) mà không cần nhập lại; có thể tắt lặp lại khi sửa.
 *  - Đối chiếu trực tiếp tổng kế hoạch với thu nhập kỳ / số dư ví ngay khi đang gõ.
 */

import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, Repeat } from 'lucide-react'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { CategoryBadge } from '../utils/categoryIcons'
import { formatVND } from '../utils/format'
import { budgetService } from '../services/budgetService'

export default function BudgetModal({
  isOpen,
  onClose,
  period = 'monthly',
  month,
  year,
  weekStart,
  periodLabel,
  expenseCategories,
  existingCategoryIds,
  editingBudget,
  monthlyIncome = 0,
  totalLimit = 0,
  totalBalance = 0,
  onSuccess,
}) {
  const isWeekly = period === 'weekly'
  const unitText = isWeekly ? 'tuần' : 'tháng'

  const [categoryId, setCategoryId] = useState('')
  const [amountLimit, setAmountLimit] = useState('')
  const [isRecurring, setIsRecurring] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const availableCategories = useMemo(
    () =>
      editingBudget
        ? expenseCategories
        : expenseCategories.filter((c) => !existingCategoryIds.includes(c.id)),
    [editingBudget, expenseCategories, existingCategoryIds]
  )

  useEffect(() => {
    if (!isOpen) return
    if (editingBudget) {
      setCategoryId(editingBudget.category_id)
      setAmountLimit(editingBudget.amount_limit)
      setIsRecurring(Boolean(editingBudget.is_recurring))
    } else {
      setCategoryId(availableCategories[0]?.id || '')
      setAmountLimit('')
      setIsRecurring(false)
    }
  }, [isOpen, editingBudget, availableCategories])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!amountLimit || Number(amountLimit) <= 0) {
      return toast.error('Vui lòng nhập hạn mức lớn hơn 0')
    }
    if (!editingBudget && !categoryId) {
      return toast.error('Vui lòng chọn danh mục chi tiêu')
    }

    setSubmitting(true)
    try {
      let saved
      if (editingBudget) {
        saved = await budgetService.update(editingBudget.id, {
          period_type: period,
          amount_limit: Number(amountLimit),
          is_recurring: isRecurring,
        })
      } else {
        const payload = {
          category_id: Number(categoryId),
          period_type: period,
          amount_limit: Number(amountLimit),
          is_recurring: isRecurring,
        }
        if (isWeekly) {
          payload.week_start = weekStart
        } else {
          payload.month = month
          payload.year = year
        }
        saved = await budgetService.create(payload)
      }

      if (saved?.warning?.message) {
        toast.error(`Đã lưu kế hoạch — Cảnh báo: ${saved.warning.message}`, { duration: 5000 })
      } else {
        toast.success(
          editingBudget
            ? 'Đã cập nhật hạn mức ngân sách'
            : isRecurring
            ? `Đã đặt ngân sách & bật lặp hằng ${unitText}`
            : `Đã thiết lập ngân sách ${unitText} mới`
        )
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  const numericLimit = Number(amountLimit) || 0
  const baseLimit = Math.max(0, totalLimit - (editingBudget?.amount_limit || 0))
  const projectedTotal = baseLimit + numericLimit
  const overIncome = monthlyIncome > 0 && projectedTotal > monthlyIncome
  const overBalance = monthlyIncome === 0 && totalBalance > 0 && projectedTotal > totalBalance

  const modalTitle = editingBudget
    ? `Sửa ngân sách ${unitText} - ${editingBudget.category_name}`
    : `Kế hoạch ngân sách ${periodLabel || (isWeekly ? 'tuần' : `tháng ${month}/${year}`)}`

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle}>
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Khối 1: Ô nhập hạn mức dự kiến & banner đối chiếu trực tiếp */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
            Hạn mức dự kiến ({unitText})
          </label>
          <CurrencyInput value={amountLimit} onChange={setAmountLimit} type="expense" />

          {overIncome ? (
            <div className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2 text-xs text-[#C93B3B] dark:text-[#F06A6A]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="tabular-nums">
                Tổng kế hoạch (<strong>{formatVND(projectedTotal)}</strong>) vượt thu nhập {unitText} (
                <strong>{formatVND(monthlyIncome)}</strong>) là{' '}
                <strong>{formatVND(projectedTotal - monthlyIncome)}</strong>
              </span>
            </div>
          ) : overBalance ? (
            <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="tabular-nums">
                Tổng kế hoạch (<strong>{formatVND(projectedTotal)}</strong>) vượt số dư hiện có (
                <strong>{formatVND(totalBalance)}</strong>)
              </span>
            </div>
          ) : monthlyIncome > 0 ? (
            <p className="mt-2.5 text-xs text-[#5E746C] dark:text-[#93ABA1] tabular-nums">
              Thu nhập {unitText}:{' '}
              <strong className="text-[#1F2E29] dark:text-[#E7F0EC]">{formatVND(monthlyIncome)}</strong>
              {' · '}Còn lại sau kế hoạch:{' '}
              <strong className="text-[#2D7A63] dark:text-[#5CC9A7]">
                {formatVND(monthlyIncome - projectedTotal)}
              </strong>
            </p>
          ) : (
            <p className="mt-2.5 text-xs text-[#6B8279] dark:text-[#8CA49A]">
              Chưa ghi khoản thu nhập nào trong {periodLabel || `${unitText} này`}
            </p>
          )}
        </div>

        {/* Khối 2: Lưới chọn danh mục chi tiêu (chỉ hiện khi tạo mới) */}
        {!editingBudget && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">
              Chọn danh mục chi tiêu
            </label>
            {availableCategories.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#93ABA1] bg-slate-50 dark:bg-[#1A2723] p-3 rounded-xl">
                Tất cả danh mục chi tiêu đã được đặt ngân sách trong {unitText} này.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {availableCategories.map((cat) => {
                  const selected = Number(categoryId) === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`flex flex-col items-center justify-center px-2 py-2.5 rounded-xl border text-center transition ${
                        selected
                          ? 'border-[#14181F] dark:border-[#5CC9A7] bg-stone-100/80 dark:bg-[#1B332B] text-[#14181F] dark:text-[#E7F0EC]'
                          : 'border-stone-200 dark:border-[#253630] hover:bg-stone-50 dark:hover:bg-[#1B2823] text-stone-700 dark:text-[#C5D8D0]'
                      }`}
                    >
                      <div className="mb-1.5">
                        <CategoryBadge icon={cat.icon} color={cat.color} size="sm" />
                      </div>
                      <span className="text-xs font-medium leading-snug break-words">{cat.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Khối 3: Công tắc bật/tắt Tự động lặp lại cho các kỳ tiếp theo */}
        <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-[#F7FAF8] dark:bg-[#182521] cursor-pointer select-none">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EAF3F0] dark:bg-[#1F3A31] text-[#2D7A63] dark:text-[#5CC9A7] flex items-center justify-center shrink-0 mt-0.5">
              <Repeat className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC]">
                Tự động lặp lại hằng {unitText}
              </p>
              <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-0.5 leading-relaxed">
                {isWeekly
                  ? 'Các tuần sau tự động có sẵn mục này trong ngân sách (có thể ngưng lặp bất cứ lúc nào).'
                  : 'Các tháng sau tự động có sẵn mục này (vd: tiền trọ, tiền mạng) mà không cần nhập lại.'}
              </p>
            </div>
          </div>

          <input
            type="checkbox"
            checked={isRecurring}
            onChange={(e) => setIsRecurring(e.target.checked)}
            className="sr-only"
          />
          <span
            aria-hidden="true"
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors mt-1 ${
              isRecurring ? 'bg-[#2D7A63]' : 'bg-slate-300 dark:bg-[#2F443D]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                isRecurring ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </label>

        {/* Nút Lưu ngân sách */}
        <button
          type="submit"
          disabled={submitting || (!editingBudget && availableCategories.length === 0)}
          className="w-full py-3 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white font-bold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu...' : editingBudget ? 'Lưu thay đổi' : 'Lưu ngân sách'}
        </button>
      </form>
    </Modal>
  )
}
