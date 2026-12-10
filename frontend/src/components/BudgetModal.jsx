import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { CategoryBadge } from '../utils/categoryIcons'
import { budgetService } from '../services/budgetService'

export default function BudgetModal({
  isOpen,
  onClose,
  month,
  year,
  expenseCategories,
  existingCategoryIds,
  editingBudget,
  onSuccess,
}) {
  const [categoryId, setCategoryId] = useState('')
  const [amountLimit, setAmountLimit] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Khi tạo mới chỉ hiển thị những danh mục chi tiêu chưa đặt ngân sách trong tháng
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
    } else {
      setCategoryId(availableCategories[0]?.id || '')
      setAmountLimit('')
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
      if (editingBudget) {
        await budgetService.update(editingBudget.id, { amount_limit: Number(amountLimit) })
        toast.success('Đã cập nhật hạn mức ngân sách')
      } else {
        await budgetService.create({
          category_id: Number(categoryId),
          month,
          year,
          amount_limit: Number(amountLimit),
        })
        toast.success('Đã thiết lập ngân sách mới')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingBudget ? `Sửa ngân sách - ${editingBudget.category_name}` : `Đặt ngân sách tháng ${month}/${year}`}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
            Hạn mức chi tối đa
          </label>
          <CurrencyInput value={amountLimit} onChange={setAmountLimit} type="expense" />
        </div>

        {!editingBudget && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">
              Chọn danh mục chi tiêu
            </label>
            {availableCategories.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#93ABA1] bg-slate-50 dark:bg-[#1A2723] p-3 rounded-xl">
                Tất cả danh mục chi tiêu đã được đặt ngân sách trong tháng này.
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