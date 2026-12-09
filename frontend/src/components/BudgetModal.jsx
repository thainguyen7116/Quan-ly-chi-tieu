import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { CategoryIcon } from '../utils/categoryIcons'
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
  const availableCategories = editingBudget
    ? expenseCategories
    : expenseCategories.filter((c) => !existingCategoryIds.includes(c.id))

  useEffect(() => {
    if (!isOpen) return
    if (editingBudget) {
      setCategoryId(editingBudget.category_id)
      setAmountLimit(editingBudget.amount_limit)
    } else {
      setCategoryId(availableCategories[0]?.id || '')
      setAmountLimit('')
    }
  }, [isOpen, editingBudget])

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
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
            Hạn mức chi tối đa
          </label>
          <CurrencyInput value={amountLimit} onChange={setAmountLimit} type="expense" />
        </div>

        {!editingBudget && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-2">
              Chọn danh mục chi tiêu
            </label>
            {availableCategories.length === 0 ? (
              <p className="text-sm text-slate-500 bg-slate-50 p-3 rounded-xl">
                Tất cả danh mục chi tiêu đã được đặt ngân sách trong tháng này.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                {availableCategories.map((cat) => {
                  const selected = Number(categoryId) === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`flex flex-col items-center p-2 rounded-xl border text-center transition ${
                        selected
                          ? 'border-teal-600 bg-teal-50 text-teal-700'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center text-white mb-1"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-medium leading-tight line-clamp-1">{cat.name}</span>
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
          className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu...' : editingBudget ? 'Lưu thay đổi' : 'Lưu ngân sách'}
        </button>
      </form>
    </Modal>
  )
}