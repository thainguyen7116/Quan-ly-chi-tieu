import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  PiggyBank, Plus, ChevronLeft, ChevronRight, Pencil, Trash2, AlertTriangle,
} from 'lucide-react'
import { budgetService } from '../services/budgetService'
import { categoryService } from '../services/categoryService'
import { formatVND } from '../utils/format'
import { CategoryIcon } from '../utils/categoryIcons'
import BudgetModal from '../components/BudgetModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Skeleton from '../components/ui/Skeleton'

const STATUS_STYLE = {
  safe: { bar: 'bg-green-500', badge: 'bg-green-50 text-green-700', label: 'An toàn' },
  warning: { bar: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700', label: 'Sắp vượt mức' },
  exceeded: { bar: 'bg-red-600', badge: 'bg-red-50 text-red-700', label: 'Vượt hạn mức' },
}

export default function Budgets() {
  const { refreshKey, triggerRefresh } = useOutletContext()

  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const [budgetData, setBudgetData] = useState(null)
  const [expenseCategories, setExpenseCategories] = useState([])
  const [loading, setLoading] = useState(true)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState(null)
  const [deletingBudget, setDeletingBudget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setLoading(true)
    Promise.all([budgetService.getAll(month, year), categoryService.getAll('expense')])
      .then(([bData, cats]) => {
        setBudgetData(bData)
        setExpenseCategories(cats)
      })
      .catch(() => toast.error('Không tải được danh sách ngân sách'))
      .finally(() => setLoading(false))
  }, [month, year, refreshKey])

  const changeMonth = (delta) => {
    let m = month + delta
    let y = year
    if (m < 1) { m = 12; y -= 1 }
    if (m > 12) { m = 1; y += 1 }
    setMonth(m)
    setYear(y)
  }

  const handleOpenAdd = () => {
    setEditingBudget(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (budget) => {
    setEditingBudget(budget)
    setIsModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!deletingBudget) return
    setDeleting(true)
    try {
      await budgetService.remove(deletingBudget.id)
      toast.success('Đã xóa ngân sách')
      setDeletingBudget(null)
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa thất bại')
    } finally {
      setDeleting(false)
    }
  }

  const budgets = budgetData?.budgets || []
  const summary = budgetData?.summary || { totalLimit: 0, totalSpent: 0, totalRemaining: 0 }
  const existingCategoryIds = budgets.map((b) => b.category_id)
  const totalPct = summary.totalLimit > 0 ? Math.min(100, (summary.totalSpent / summary.totalLimit) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Header + Chọn tháng + Nút thêm */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-800">Ngân sách tháng</h2>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
            <button onClick={() => changeMonth(-1)} className="p-1 hover:bg-slate-100 rounded-lg">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <span className="text-sm font-semibold text-slate-700 min-w-[100px] text-center">
              Tháng {month}/{year}
            </span>
            <button onClick={() => changeMonth(1)} className="p-1 hover:bg-slate-100 rounded-lg">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Đặt ngân sách</span>
          </button>
        </div>
      </div>

      {/* Thẻ tổng quan ngân sách tháng */}
      {budgets.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
            <div>
              <p className="text-xs text-slate-500">Tổng hạn mức</p>
              <p className="text-base sm:text-lg font-bold text-slate-800 tabular-nums mt-0.5">
                {formatVND(summary.totalLimit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Đã chi tiêu</p>
              <p className="text-base sm:text-lg font-bold text-red-600 tabular-nums mt-0.5">
                {formatVND(summary.totalSpent)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {summary.totalRemaining >= 0 ? 'Còn lại' : 'Vượt tổng mức'}
              </p>
              <p
                className={`text-base sm:text-lg font-bold tabular-nums mt-0.5 ${
                  summary.totalRemaining >= 0 ? 'text-teal-600' : 'text-red-600'
                }`}
              >
                {formatVND(Math.abs(summary.totalRemaining))}
              </p>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                totalPct >= 100 ? 'bg-red-600' : totalPct >= 70 ? 'bg-amber-500' : 'bg-teal-600'
              }`}
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Danh sách thẻ ngân sách từng danh mục */}
      {loading ? (
        <Skeleton rows={3} />
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={`Chưa có ngân sách tháng ${month}/${year}`}
          description="Đặt hạn mức chi tiêu cho từng danh mục để kiểm soát dòng tiền và nhận cảnh báo sớm."
          actionLabel="+ Đặt ngân sách đầu tiên"
          onAction={handleOpenAdd}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const style = STATUS_STYLE[b.status] || STATUS_STYLE.safe
            const barWidth = Math.min(100, b.percentage)
            return (
              <div key={b.id} className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: b.category_color || '#64748B' }}
                    >
                      <CategoryIcon name={b.category_icon} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-800 truncate">{b.category_name}</h3>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${style.badge}`}>
                        {style.label} ({b.percentage}%)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleOpenEdit(b)}
                      className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                      title="Sửa hạn mức"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeletingBudget(b)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      title="Xóa ngân sách"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Thanh tiến trình */}
                <div>
                  <div className="flex justify-between text-xs mb-1.5 tabular-nums">
                    <span className="font-semibold text-slate-700">Đã chi: {formatVND(b.spent)}</span>
                    <span className="text-slate-500">Hạn mức: {formatVND(b.amount_limit)}</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${style.bar}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>

                {/* Dòng thông tin còn lại / định mức ngày */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  {b.remaining >= 0 ? (
                    <>
                      <span className="text-slate-500">
                        Còn lại: <strong className="text-slate-800 tabular-nums">{formatVND(b.remaining)}</strong>
                      </span>
                      {b.remainingDays > 0 ? (
                        <span className="text-teal-700 font-medium tabular-nums">
                          ~{formatVND(b.dailyAllowance)}/ngày ({b.remainingDays} ngày)
                        </span>
                      ) : (
                        <span className="text-slate-400">Đã hết tháng</span>
                      )}
                    </>
                  ) : (
                    <span className="text-red-600 font-semibold flex items-center gap-1 tabular-nums">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Vượt hạn mức {formatVND(Math.abs(b.remaining))}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <BudgetModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        month={month}
        year={year}
        expenseCategories={expenseCategories}
        existingCategoryIds={existingCategoryIds}
        editingBudget={editingBudget}
        onSuccess={triggerRefresh}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingBudget)}
        onClose={() => setDeletingBudget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Xóa ngân sách?"
        message={`Bạn có chắc muốn xóa hạn mức chi tiêu của danh mục "${deletingBudget?.category_name}" trong tháng ${month}/${year}?`}
      />
    </div>
  )
}