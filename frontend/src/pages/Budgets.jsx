import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { PiggyBank } from 'lucide-react'
import { budgetService } from '../services/budgetService'
import { categoryService } from '../services/categoryService'
import { formatVND } from '../utils/format'
import { CategoryBadge } from '../utils/categoryIcons'
import RevealableMoney from '../components/ui/RevealableMoney'
import BudgetModal from '../components/BudgetModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Skeleton from '../components/ui/Skeleton'

const STATUS_STYLE = {
  safe: { bar: 'bg-[#2D7A63] dark:bg-[#399B7E]', badge: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]', label: 'An toàn' },
  warning: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Sắp vượt mức' },
  exceeded: { bar: 'bg-[#C93B3B] dark:bg-[#F06A6A]', badge: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]', label: 'Vượt hạn mức' },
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
    if (m < 1) {
      m = 12
      y -= 1
    }
    if (m > 12) {
      m = 1
      y += 1
    }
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
  const totalPct =
    summary.totalLimit > 0 ? Math.min(100, (summary.totalSpent / summary.totalLimit) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Header Ngân sách gọn gàng */}
      <section className="ledger-card rounded-2xl px-6 py-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Ngân sách tháng</h2>
          <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-0.5">
            Đặt hạn mức chi tiêu cho từng danh mục để kiểm soát dòng tiền
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#F6F8F7] dark:bg-[#101815] px-2.5 py-1.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630]">
            <button
              onClick={() => changeMonth(-1)}
              className="px-2 py-0.5 hover:bg-white dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
            >
              ‹
            </button>
            <span className="text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC] min-w-[104px] text-center">
              Tháng {month}/{year}
            </span>
            <button
              onClick={() => changeMonth(1)}
              className="px-2 py-0.5 hover:bg-white dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
            >
              ›
            </button>
          </div>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition shadow-sm"
          >
            + Đặt ngân sách
          </button>
        </div>
      </section>

      {/* Tổng quan ngân sách — chỉ ẩn 3 con số tổng */}
      {budgets.length > 0 && (
        <div className="ledger-card p-5 rounded-2xl space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1">Tổng hạn mức</p>
              <RevealableMoney
                amount={summary.totalLimit}
                className="text-lg font-bold text-[#1F2E29] dark:text-[#E7F0EC]"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1">Tổng đã chi</p>
              <RevealableMoney
                amount={summary.totalSpent}
                className="text-lg font-bold text-[#C93B3B] dark:text-[#F06A6A]"
              />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1">
                {summary.totalRemaining >= 0 ? 'Tổng còn lại' : 'Vượt tổng mức'}
              </p>
              <RevealableMoney
                amount={Math.abs(summary.totalRemaining)}
                className={`text-lg font-bold ${
                  summary.totalRemaining >= 0 ? 'text-[#2D7A63] dark:text-[#5CC9A7]' : 'text-[#C93B3B] dark:text-[#F06A6A]'
                }`}
              />
            </div>
          </div>

          <div className="w-full h-2.5 bg-[#E4ECE8] dark:bg-[#253630] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                totalPct >= 100 ? 'bg-[#C93B3B] dark:bg-[#F06A6A]' : totalPct >= 70 ? 'bg-amber-500' : 'bg-[#2D7A63] dark:bg-[#399B7E]'
              }`}
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Danh sách chi tiết từng danh mục — hiển thị số tiền trực tiếp */}
      {loading ? (
        <Skeleton rows={3} />
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={`Chưa có ngân sách tháng ${month}/${year}`}
          description="Đặt hạn mức chi tiêu theo từng mục để chủ động kiểm soát dòng tiền."
          actionLabel="+ Đặt ngân sách đầu tiên"
          onAction={handleOpenAdd}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const style = STATUS_STYLE[b.status] || STATUS_STYLE.safe
            const barWidth = Math.min(100, b.percentage)
            return (
              <div key={b.id} className="ledger-card p-5 rounded-2xl space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryBadge icon={b.category_icon} color={b.category_color} size="lg" />
                    <div className="min-w-0">
                      <h3 className="font-bold text-[#1F2E29] dark:text-[#E7F0EC] leading-snug break-words">
                        {b.category_name}
                      </h3>
                      <span
                        className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${style.badge}`}
                      >
                        {style.label} ({b.percentage}%)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleOpenEdit(b)}
                      className="px-2 py-1 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] rounded-lg"
                    >
                      Sửa
                    </button>
                    <button
                      onClick={() => setDeletingBudget(b)}
                      className="px-2 py-1 text-xs font-semibold text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                    >
                      Xóa
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5 tabular-nums">
                    <span className="font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Đã chi: {formatVND(b.spent)}</span>
                    <span className="text-[#6B8279] dark:text-[#93ABA1]">Hạn mức: {formatVND(b.amount_limit)}</span>
                  </div>
                  <div className="w-full h-2.5 bg-[#E4ECE8] dark:bg-[#253630] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${style.bar}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#ECF2EF] dark:border-[#1E2D28] flex items-center justify-between text-xs">
                  {b.remaining >= 0 ? (
                    <>
                      <span className="text-[#6B8279] dark:text-[#93ABA1]">
                        Còn lại:{' '}
                        <strong className="text-[#1F2E29] dark:text-[#E7F0EC] tabular-nums">
                          {formatVND(b.remaining)}
                        </strong>
                      </span>
                      {b.remainingDays > 0 ? (
                        <span className="text-[#2D7A63] dark:text-[#5CC9A7] font-bold tabular-nums">
                          ~{formatVND(b.dailyAllowance)}/ngày ({b.remainingDays} ngày)
                        </span>
                      ) : (
                        <span className="text-[#8CA098]">Đã hết tháng</span>
                      )}
                    </>
                  ) : (
                    <span className="text-[#C93B3B] dark:text-[#F06A6A] font-bold tabular-nums">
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
