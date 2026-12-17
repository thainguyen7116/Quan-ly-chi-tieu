/**
 * ============================================================================
 * Budgets.jsx — Trang Kế hoạch Ngân sách theo Tháng / Tuần & Lặp lại (Route `/budgets`)
 * ============================================================================
 * Tính năng chính:
 *  - Chuyển đổi giữa chế độ **Theo tháng** và **Theo tuần** (Thứ 2 -> Chủ nhật).
 *  - Hỗ trợ bật **Lặp lại hằng tháng / hằng tuần** để các kỳ sau tự động có sẵn mục cố định
 *    (vd: tiền trọ, tiền mạng) mà không cần nhập lại, kèm nút **Ngưng lặp** bất cứ lúc nào.
 *  - Hiển thị cảnh báo vượt thu nhập / vượt số dư / vượt hạn mức và 3 modal phân tích chi tiết
 *    ("Thu nhập", "Tổng kế hoạch", "Thực tế đã chi").
 */

import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertTriangle, ChevronRight, PiggyBank, Repeat } from 'lucide-react'
import { budgetService } from '../services/budgetService'
import { categoryService } from '../services/categoryService'
import { transactionService } from '../services/transactionService'
import { formatVND } from '../utils/format'
import { CategoryBadge } from '../utils/categoryIcons'
import BudgetModal from '../components/BudgetModal'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Skeleton from '../components/ui/Skeleton'

// ============================================================================
// HÀM TIỆN ÍCH NGÀY / TUẦN & BẢNG PHONG CÁCH TRẠNG THÁI
// ============================================================================

const formatShortDate = (isoDate) => {
  if (!isoDate) return ''
  const [, m, d] = isoDate.split('-')
  return `${d}/${m}`
}

const formatLocalISO = (d) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// Tính ngày Thứ 2 (weekStart) và Chủ nhật (weekEnd) của tuần chứa `baseDate`
const getWeekRange = (baseDate = new Date()) => {
  const clean = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate())
  const offsetFromMonday = (clean.getDay() + 6) % 7
  const monday = new Date(clean)
  monday.setDate(clean.getDate() - offsetFromMonday)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  return {
    weekStart: formatLocalISO(monday),
    weekEnd: formatLocalISO(sunday),
  }
}

const shiftWeekISO = (weekStartISO, deltaWeeks) => {
  const [y, m, d] = weekStartISO.split('-').map(Number)
  const dt = new Date(y, m - 1, d + deltaWeeks * 7)
  return getWeekRange(dt)
}

const STATUS_STYLE = {
  safe: { bar: 'bg-[#2D7A63] dark:bg-[#399B7E]', badge: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]', label: 'Trong kế hoạch' },
  warning: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Sắp vượt mức' },
  exceeded: { bar: 'bg-[#C93B3B] dark:bg-[#F06A6A]', badge: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]', label: 'Vượt kế hoạch' },
  over_income: { bar: 'bg-[#C93B3B] dark:bg-[#F06A6A]', badge: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]', label: 'Vượt thu nhập' },
  over_balance: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Vượt số dư' },
  plan_warning: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Kế hoạch vượt thu' },
}

export default function Budgets() {
  const { refreshKey, triggerRefresh } = useOutletContext()

  // Chế độ xem: 'monthly' (Theo tháng) hoặc 'weekly' (Theo tuần)
  const [period, setPeriod] = useState('monthly')

  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const currentWeek = getWeekRange(now)
  const [weekRange, setWeekRange] = useState(currentWeek)

  const [budgetData, setBudgetData] = useState(null)
  const [expenseCategories, setExpenseCategories] = useState([])
  const [loading, setLoading] = useState(true)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState(null)
  const [deletingBudget, setDeletingBudget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [stoppingRule, setStoppingRule] = useState(null)
  const [stopping, setStopping] = useState(false)

  const [detailModal, setDetailModal] = useState(null) // 'income' | 'plan' | 'spent' | null
  const [periodExpenses, setPeriodExpenses] = useState([])
  const [loadingExpenses, setLoadingExpenses] = useState(false)
  const [periodIncomes, setPeriodIncomes] = useState([])
  const [loadingIncomes, setLoadingIncomes] = useState(false)

  const isWeekly = period === 'weekly'
  const unitText = isWeekly ? 'tuần' : 'tháng'
  const periodLabel = isWeekly
    ? `tuần ${formatShortDate(weekRange.weekStart)} – ${formatShortDate(weekRange.weekEnd)}`
    : `tháng ${month}/${year}`

  // Tải đồng thời kế hoạch ngân sách (tháng hoặc tuần) và danh mục chi tiêu
  useEffect(() => {
    setLoading(true)
    Promise.all([
      budgetService.getByPeriod({
        period,
        month,
        year,
        weekStart: weekRange.weekStart,
      }),
      categoryService.getAll('expense'),
    ])
      .then(([bData, cats]) => {
        setBudgetData(bData)
        setExpenseCategories(cats)
      })
      .catch(() => toast.error('Không tải được danh sách ngân sách'))
      .finally(() => setLoading(false))
  }, [period, month, year, weekRange.weekStart, refreshKey])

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

  const changeWeek = (delta) => {
    setWeekRange((prev) => shiftWeekISO(prev.weekStart, delta))
  }

  const handleOpenAdd = () => {
    setEditingBudget(null)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (budget) => {
    setEditingBudget(budget)
    setIsModalOpen(true)
  }

  const buildTxParams = (type) =>
    isWeekly
      ? { startDate: weekRange.weekStart, endDate: weekRange.weekEnd, type, limit: 100 }
      : { month, year, type, limit: 100 }

  const handleOpenSpentDetail = () => {
    setDetailModal('spent')
    setLoadingExpenses(true)
    transactionService
      .getAll(buildTxParams('expense'))
      .then((res) => setPeriodExpenses(res?.transactions || []))
      .catch(() => setPeriodExpenses([]))
      .finally(() => setLoadingExpenses(false))
  }

  const handleOpenIncomeDetail = () => {
    setDetailModal('income')
    setLoadingIncomes(true)
    transactionService
      .getAll(buildTxParams('income'))
      .then((res) => setPeriodIncomes(res?.transactions || []))
      .catch(() => setPeriodIncomes([]))
      .finally(() => setLoadingIncomes(false))
  }

  const handleConfirmDelete = async () => {
    if (!deletingBudget) return
    setDeleting(true)
    try {
      await budgetService.remove(deletingBudget.id, { period, stopRecurring: false })
      toast.success(`Đã xóa ngân sách ${unitText}`)
      setDeletingBudget(null)
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa thất bại')
    } finally {
      setDeleting(false)
    }
  }

  const handleConfirmStopRecurring = async () => {
    if (!stoppingRule) return
    setStopping(true)
    try {
      const res = await budgetService.stopRecurring(stoppingRule.recurringId)
      toast.success(res.message || 'Đã ngưng lặp lại tự động')
      setStoppingRule(null)
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể ngưng lặp lại')
    } finally {
      setStopping(false)
    }
  }

  const budgets = budgetData?.budgets || []
  const recurringRules = budgetData?.recurringRules || []
  const summary = budgetData?.summary || {
    totalLimit: 0,
    totalSpent: 0,
    totalRemaining: 0,
    monthlyIncome: 0,
    totalBalance: 0,
    planOverIncome: false,
    planOverIncomeAmount: 0,
    planExceedsBalance: false,
    planExceedsBalanceAmount: 0,
  }

  const existingCategoryIds = budgets.map((b) => b.category_id)
  const exceededBudgets = budgets.filter((b) => b.status === 'exceeded')
  const totalPct =
    summary.totalLimit > 0 ? Math.min(100, (summary.totalSpent / summary.totalLimit) * 100) : 0
  const isCurrentWeek = weekRange.weekStart === currentWeek.weekStart

  return (
    <div className="space-y-5">
      {/* Header Kế hoạch ngân sách + Bộ chuyển Theo tháng / Theo tuần */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">
            {isWeekly ? 'Ngân sách tuần' : 'Ngân sách tháng'}
          </h2>
          <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-0.5">
            Kế hoạch chi tiêu {periodLabel} — tự động đối chiếu với giao dịch thực tế &amp; thu nhập
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Bộ chuyển đổi kỳ: Theo tháng / Theo tuần */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EAEFEC] dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630]">
            {[
              { id: 'monthly', label: 'Theo tháng' },
              { id: 'weekly', label: 'Theo tuần' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  period === tab.id
                    ? 'bg-white dark:bg-[#21352E] text-[#1F2E29] dark:text-[#E7F0EC] shadow-xs'
                    : 'text-[#5E746C] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Bộ điều hướng kỳ (Tháng hoặc Tuần) */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#141E1B] px-2.5 py-1.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630]">
            <button
              type="button"
              onClick={() => (isWeekly ? changeWeek(-1) : changeMonth(-1))}
              className="px-2 py-0.5 hover:bg-[#EAF3F0] dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
              aria-label={isWeekly ? 'Tuần trước' : 'Tháng trước'}
            >
              ‹
            </button>
            <span className="text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC] min-w-[112px] text-center tabular-nums">
              {isWeekly
                ? `${formatShortDate(weekRange.weekStart)} – ${formatShortDate(weekRange.weekEnd)}`
                : `Tháng ${month}/${year}`}
            </span>
            <button
              type="button"
              onClick={() => (isWeekly ? changeWeek(1) : changeMonth(1))}
              className="px-2 py-0.5 hover:bg-[#EAF3F0] dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
              aria-label={isWeekly ? 'Tuần sau' : 'Tháng sau'}
            >
              ›
            </button>
          </div>

          {isWeekly && !isCurrentWeek && (
            <button
              type="button"
              onClick={() => setWeekRange(currentWeek)}
              className="px-2.5 py-2 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#141E1B] text-xs font-semibold text-[#2D7A63] dark:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] transition"
            >
              Tuần này
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition shadow-sm"
          >
            + Đặt ngân sách
          </button>
        </div>
      </div>

      {/* Thanh quản lý nhanh các mục đang bật Tự động lặp lại (có nút Ngưng lặp 1 chạm) */}
      {recurringRules.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-[#F2F8F5] dark:bg-[#14231E] border border-[#CFE4DA] dark:border-[#244036] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#236350] dark:text-[#6EE7B7] flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5" />
              Đang tự động lặp lại hằng {unitText} ({recurringRules.length} mục)
            </p>
            <span className="text-[11px] text-[#5E746C] dark:text-[#93ABA1]">
              Tự thêm vào mỗi {unitText} mới
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {recurringRules.map((rule) => (
              <div
                key={rule.id}
                className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-xl bg-white dark:bg-[#101815] border border-[#DCE7E2] dark:border-[#253630] text-xs"
              >
                <span className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC]">
                  {rule.category_name}
                </span>
                <span className="text-[#5E746C] dark:text-[#93ABA1] tabular-nums">
                  {formatVND(rule.amount_limit)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setStoppingRule({
                      recurringId: rule.id,
                      categoryName: rule.category_name,
                      amountLimit: rule.amount_limit,
                    })
                  }
                  className="px-2 py-0.5 rounded-lg text-[11px] font-semibold text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 transition"
                >
                  Ngưng lặp
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cảnh báo 1: Tổng kế hoạch vượt thu nhập kỳ */}
      {summary.planOverIncome && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#C93B3B] dark:text-[#F06A6A] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-[#C93B3B] dark:text-[#F06A6A]">
              Kế hoạch {unitText} đang vượt thu nhập {formatVND(summary.planOverIncomeAmount)}
            </p>
            <p className="text-xs text-[#6B4A4A] dark:text-[#E5B4B4] mt-0.5 tabular-nums">
              Tổng kế hoạch: <strong>{formatVND(summary.totalLimit)}</strong> · Thu nhập {periodLabel}:{' '}
              <strong>{formatVND(summary.monthlyIncome)}</strong>
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo 2: Chưa ghi thu nhập kỳ nhưng kế hoạch vượt số dư ví */}
      {!summary.planOverIncome && summary.planExceedsBalance && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-amber-800 dark:text-amber-300">
              Kế hoạch {unitText} đang vượt số dư ví {formatVND(summary.planExceedsBalanceAmount)}
            </p>
            <p className="text-xs text-amber-700/90 dark:text-amber-200/80 mt-0.5 tabular-nums">
              Tổng kế hoạch: <strong>{formatVND(summary.totalLimit)}</strong> · Tổng số dư hiện có:{' '}
              <strong>{formatVND(summary.totalBalance)}</strong> (chưa ghi thu nhập {periodLabel})
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo 3: Danh mục đã chi thực tế vượt kế hoạch */}
      {exceededBudgets.length > 0 && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#C93B3B] dark:text-[#F06A6A] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-[#C93B3B] dark:text-[#F06A6A]">
              {exceededBudgets.length} mục đã chi vượt kế hoạch {unitText}
            </p>
            <p className="text-xs text-[#6B4A4A] dark:text-[#E5B4B4] mt-0.5 tabular-nums">
              {exceededBudgets
                .map((b) => `${b.category_name} (+${formatVND(Math.abs(b.remaining))})`)
                .join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Khối tổng quan kế hoạch & thực chi */}
      {budgets.length > 0 && (
        <div className="ledger-card p-5 rounded-2xl space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={handleOpenIncomeDetail}
              className="text-left p-2.5 -m-1 rounded-xl hover:bg-[#F4F9F6] dark:hover:bg-[#1B2A25] transition group"
            >
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1 flex items-center gap-1 group-hover:text-[#2D7A63] dark:group-hover:text-[#5CC9A7]">
                <span>{isWeekly ? 'Thu nhập tuần' : `Thu nhập tháng ${month}`}</span>
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="text-lg font-bold text-[#2D7A63] dark:text-[#5CC9A7] tabular-nums">
                {formatVND(summary.monthlyIncome)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDetailModal('plan')}
              className="text-left p-2.5 -m-1 rounded-xl hover:bg-[#F4F9F6] dark:hover:bg-[#1B2A25] transition group"
            >
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1 flex items-center gap-1 group-hover:text-[#2D7A63] dark:group-hover:text-[#5CC9A7]">
                <span>Tổng kế hoạch</span>
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p
                className={`text-lg font-bold tabular-nums ${
                  summary.planOverIncome || summary.planExceedsBalance
                    ? 'text-[#C93B3B] dark:text-[#F06A6A]'
                    : 'text-[#1F2E29] dark:text-[#E7F0EC]'
                }`}
              >
                {formatVND(summary.totalLimit)}
              </p>
            </button>

            <button
              type="button"
              onClick={handleOpenSpentDetail}
              className="text-left p-2.5 -m-1 rounded-xl hover:bg-[#F4F9F6] dark:hover:bg-[#1B2A25] transition group"
            >
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1 flex items-center gap-1 group-hover:text-[#C93B3B] dark:group-hover:text-[#F06A6A]">
                <span>Thực tế đã chi</span>
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="text-lg font-bold text-[#C93B3B] dark:text-[#F06A6A] tabular-nums">
                {formatVND(summary.totalSpent)}
              </p>
            </button>

            <div className="p-2.5 -m-1 rounded-xl">
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1">
                {summary.totalRemaining >= 0 ? 'Còn lại theo kế hoạch' : 'Vượt kế hoạch'}
              </p>
              <p
                className={`text-lg font-bold tabular-nums ${
                  summary.totalRemaining >= 0 ? 'text-[#2D7A63] dark:text-[#5CC9A7]' : 'text-[#C93B3B] dark:text-[#F06A6A]'
                }`}
              >
                {formatVND(Math.abs(summary.totalRemaining))}
              </p>
            </div>
          </div>

          <div className="w-full h-2.5 bg-[#E4ECE8] dark:bg-[#253630] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                totalPct >= 100 || summary.planOverIncome
                  ? 'bg-[#C93B3B] dark:bg-[#F06A6A]'
                  : totalPct >= 70 || summary.planExceedsBalance
                  ? 'bg-amber-500'
                  : 'bg-[#2D7A63] dark:bg-[#399B7E]'
              }`}
              style={{ width: `${totalPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Danh sách chi tiết từng danh mục */}
      {loading && !budgetData ? (
        <Skeleton rows={3} />
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={`Chưa có ngân sách ${periodLabel}`}
          description={
            isWeekly
              ? 'Đặt hạn mức chi tiêu theo tuần (vd: Ăn uống 500k/tuần) để kiểm soát sát từng ngày.'
              : 'Đặt hạn mức chi tiêu theo từng mục và bật lặp lại cho các khoản cố định như tiền trọ.'
          }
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
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${style.badge}`}
                        >
                          {style.label} ({b.percentage}%)
                        </span>
                        {b.is_recurring && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                            <Repeat className="w-3 h-3" />
                            Lặp hằng {unitText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {b.is_recurring && b.recurring_id && (
                      <button
                        type="button"
                        onClick={() =>
                          setStoppingRule({
                            recurringId: b.recurring_id,
                            categoryName: b.category_name,
                            amountLimit: b.amount_limit,
                          })
                        }
                        title="Ngưng lặp lại các kỳ sau"
                        className="px-2 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg"
                      >
                        Ngưng lặp
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(b)}
                      className="px-2 py-1 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] rounded-lg"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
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
                        <span className="text-[#8CA098]">Đã hết {unitText}</span>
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

      {/* Modal thêm mới / chỉnh sửa hạn mức ngân sách */}
      <BudgetModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        period={period}
        month={month}
        year={year}
        weekStart={weekRange.weekStart}
        periodLabel={periodLabel}
        expenseCategories={expenseCategories}
        existingCategoryIds={existingCategoryIds}
        editingBudget={editingBudget}
        monthlyIncome={summary.monthlyIncome}
        totalLimit={summary.totalLimit}
        totalBalance={summary.totalBalance}
        onSuccess={triggerRefresh}
      />

      {/* Hộp thoại xác nhận xóa ngân sách 1 kỳ */}
      <ConfirmDialog
        isOpen={Boolean(deletingBudget)}
        onClose={() => setDeletingBudget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={`Xóa ngân sách ${unitText}?`}
        message={
          deletingBudget?.is_recurring
            ? `Xóa hạn mức "${deletingBudget?.category_name}" khỏi ${periodLabel}? (Các ${unitText} sau vẫn tự lặp cho đến khi bạn bấm "Ngưng lặp".)`
            : `Bạn có chắc muốn xóa hạn mức chi tiêu của danh mục "${deletingBudget?.category_name}" trong ${periodLabel}?`
        }
      />

      {/* Hộp thoại xác nhận ngưng lặp lại tự động */}
      <ConfirmDialog
        isOpen={Boolean(stoppingRule)}
        onClose={() => setStoppingRule(null)}
        onConfirm={handleConfirmStopRecurring}
        loading={stopping}
        title="Ngưng lặp lại tự động?"
        message={`Ngưng tự động lặp lại mục "${stoppingRule?.categoryName}" (${formatVND(stoppingRule?.amountLimit || 0)}/${unitText})? Các ${unitText} đã tạo vẫn được giữ nguyên, từ ${unitText} sau sẽ không tự thêm nữa.`}
      />

      {/* Modal chi tiết Thu nhập kỳ */}
      <Modal
        isOpen={detailModal === 'income'}
        onClose={() => setDetailModal(null)}
        title={`Thu nhập ${periodLabel}`}
        maxWidthClass="sm:max-w-lg"
      >
        {loadingIncomes ? (
          <Skeleton rows={3} />
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F6F8F7] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-[#6B8279] dark:text-[#93ABA1]">
                Tổng thu nhập ({periodIncomes.length} khoản)
              </span>
              <span className="text-base font-bold text-[#2D7A63] dark:text-[#5CC9A7]">
                +{formatVND(summary.monthlyIncome)}
              </span>
            </div>

            {periodIncomes.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
                Chưa có khoản thu nhập nào trong {periodLabel}
              </p>
            ) : (
              (() => {
                const groupsMap = {}
                for (const tx of periodIncomes) {
                  const key = tx.category_id || 'other'
                  if (!groupsMap[key]) {
                    groupsMap[key] = {
                      key,
                      name: tx.category_name || 'Thu nhập khác',
                      icon: tx.category_icon,
                      color: tx.category_color || '#2D7A63',
                      total: 0,
                      items: [],
                    }
                  }
                  groupsMap[key].total += tx.amount
                  groupsMap[key].items.push(tx)
                }
                const incomeGroups = Object.values(groupsMap).sort((a, b) => b.total - a.total)

                return (
                  <div className="space-y-3">
                    {incomeGroups.map((g) => {
                      const sharePct =
                        summary.monthlyIncome > 0
                          ? Math.round((g.total / summary.monthlyIncome) * 1000) / 10
                          : 0
                      return (
                        <div
                          key={g.key}
                          className="p-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#101815] space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CategoryBadge icon={g.icon} color={g.color} size="sm" />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                                  {g.name}
                                </p>
                                <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] tabular-nums">
                                  Chiếm {sharePct}% tổng thu
                                </p>
                              </div>
                            </div>
                            <span className="text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7] tabular-nums shrink-0">
                              +{formatVND(g.total)}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-[#ECF2EF] dark:border-[#1E2D28] space-y-1.5">
                            {g.items.map((tx) => (
                              <div key={tx.id} className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-[#5E746C] dark:text-[#93ABA1] truncate">
                                  {formatShortDate(tx.transaction_date)} · {tx.wallet_name}
                                  {tx.note ? ` · ${tx.note}` : ''}
                                </span>
                                <span className="font-semibold text-[#2D7A63] dark:text-[#5CC9A7] tabular-nums shrink-0">
                                  +{formatVND(tx.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })()
            )}
          </div>
        )}
      </Modal>

      {/* Modal chi tiết Tổng kế hoạch */}
      <Modal
        isOpen={detailModal === 'plan'}
        onClose={() => setDetailModal(null)}
        title={`Tổng kế hoạch ${periodLabel}`}
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[#F6F8F7] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <div>
              <span className="text-[#6B8279] dark:text-[#93ABA1]">Tổng phân bổ ({budgets.length} mục)</span>
              <p
                className={`text-lg font-bold mt-0.5 ${
                  summary.planOverIncome || summary.planExceedsBalance
                    ? 'text-[#C93B3B] dark:text-[#F06A6A]'
                    : 'text-[#1F2E29] dark:text-[#E7F0EC]'
                }`}
              >
                {formatVND(summary.totalLimit)}
              </p>
            </div>
            {summary.monthlyIncome > 0 && (
              <div className="text-right">
                <span className="text-[#6B8279] dark:text-[#93ABA1]">So với thu nhập {unitText}</span>
                <p
                  className={`text-sm font-bold mt-0.5 ${
                    summary.planOverIncome
                      ? 'text-[#C93B3B] dark:text-[#F06A6A]'
                      : 'text-[#2D7A63] dark:text-[#5CC9A7]'
                  }`}
                >
                  {summary.planOverIncome
                    ? `Vượt ${formatVND(summary.planOverIncomeAmount)}`
                    : `Còn ${formatVND(summary.monthlyIncome - summary.totalLimit)}`}
                </p>
              </div>
            )}
          </div>

          <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28]">
            {[...budgets]
              .sort((a, b) => b.amount_limit - a.amount_limit)
              .map((b) => {
                const sharePct =
                  summary.totalLimit > 0
                    ? Math.round((b.amount_limit / summary.totalLimit) * 1000) / 10
                    : 0
                return (
                  <div key={b.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryBadge icon={b.category_icon} color={b.category_color} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                            {b.category_name}
                          </p>
                          <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] tabular-nums">
                            Chiếm {sharePct}% kế hoạch
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] tabular-nums shrink-0">
                        {formatVND(b.amount_limit)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#E4ECE8] dark:bg-[#253630] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2D7A63] dark:bg-[#399B7E]"
                        style={{ width: `${Math.min(100, sharePct)}%` }}
                      />
                    </div>
                  </div>
                )
              })}
          </div>
        </div>
      </Modal>

      {/* Modal chi tiết Thực tế đã chi */}
      <Modal
        isOpen={detailModal === 'spent'}
        onClose={() => setDetailModal(null)}
        title={`Thực tế đã chi ${periodLabel}`}
        maxWidthClass="sm:max-w-lg"
      >
        {loadingExpenses ? (
          <Skeleton rows={3} />
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F6F8F7] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-[#6B8279] dark:text-[#93ABA1]">Đã chi trong các mục kế hoạch</span>
              <span className="text-base font-bold text-[#C93B3B] dark:text-[#F06A6A]">
                {formatVND(summary.totalSpent)}
              </span>
            </div>

            {(() => {
              const spentBudgets = [...budgets]
                .filter((b) => b.spent > 0)
                .sort((a, b) => b.spent - a.spent)
              const budgetedCatIds = new Set(budgets.map((b) => b.category_id))
              const unbudgetedTx = periodExpenses.filter((tx) => !budgetedCatIds.has(tx.category_id))

              if (spentBudgets.length === 0 && unbudgetedTx.length === 0) {
                return (
                  <p className="py-8 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
                    Chưa có khoản chi nào trong {periodLabel}
                  </p>
                )
              }

              return (
                <div className="space-y-4">
                  {spentBudgets.length > 0 && (
                    <div className="space-y-3">
                      {spentBudgets.map((b) => {
                        const catTx = periodExpenses.filter((tx) => tx.category_id === b.category_id)
                        const style = STATUS_STYLE[b.status] || STATUS_STYLE.safe
                        return (
                          <div
                            key={b.id}
                            className="p-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#101815] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <CategoryBadge icon={b.category_icon} color={b.category_color} size="sm" />
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                                    {b.category_name}
                                  </p>
                                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${style.badge}`}>
                                    {b.percentage}% kế hoạch
                                  </span>
                                </div>
                              </div>
                              <div className="text-right tabular-nums shrink-0">
                                <p className="text-sm font-bold text-[#C93B3B] dark:text-[#F06A6A]">
                                  {formatVND(b.spent)}
                                </p>
                                <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1]">
                                  / {formatVND(b.amount_limit)}
                                </p>
                              </div>
                            </div>

                            {catTx.length > 0 && (
                              <div className="pt-2 border-t border-[#ECF2EF] dark:border-[#1E2D28] space-y-1.5">
                                {catTx.map((tx) => (
                                  <div key={tx.id} className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-[#5E746C] dark:text-[#93ABA1] truncate">
                                      {formatShortDate(tx.transaction_date)} · {tx.wallet_name}
                                      {tx.note ? ` · ${tx.note}` : ''}
                                    </span>
                                    <span className="font-semibold text-[#C93B3B] dark:text-[#F06A6A] tabular-nums shrink-0">
                                      -{formatVND(tx.amount)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {unbudgetedTx.length > 0 && (
                    <div className="pt-3 border-t border-[#ECF2EF] dark:border-[#1E2D28] space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#6B8279] dark:text-[#93ABA1]">
                        Khoản chi ngoài kế hoạch ({unbudgetedTx.length})
                      </p>
                      <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28] rounded-xl border border-[#DCE7E2] dark:border-[#253630] px-3">
                        {unbudgetedTx.map((tx) => (
                          <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                                {tx.category_name || 'Chưa phân loại'}
                              </p>
                              <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] truncate">
                                {formatShortDate(tx.transaction_date)} · {tx.wallet_name}
                                {tx.note ? ` · ${tx.note}` : ''}
                              </p>
                            </div>
                            <span className="font-bold text-[#C93B3B] dark:text-[#F06A6A] tabular-nums shrink-0">
                              -{formatVND(tx.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        )}
      </Modal>
    </div>
  )
}
