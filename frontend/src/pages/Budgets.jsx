/**
 * ============================================================================
 * Budgets.jsx — Trang Kế hoạch Ngân sách tháng (Route `/budgets`)
 * ============================================================================
 * Luồng nghiệp vụ chính:
 *  - Tải đồng thời kế hoạch ngân sách tháng (`budgetService.getAll`) và danh mục chi tiêu.
 *  - Hiển thị các dải cảnh báo thông minh từ backend:
 *    + `planOverIncome`: tổng kế hoạch đặt ra vượt quá thu nhập tháng.
 *    + `planExceedsBalance`: chưa có thu nhập tháng nhưng kế hoạch vượt tổng số dư ví.
 *    + `exceededBudgets`: liệt kê các danh mục đã chi thực tế vượt hạn mức.
 *  - Khối tổng quan có 3 ô bấm được để xem chi tiết:
 *    + "Thu nhập tháng ›" -> tải và gom nhóm các khoản thu nhập trong tháng theo danh mục.
 *    + "Tổng kế hoạch ›" -> xem cơ cấu phân bổ % từng mục kế hoạch.
 *    + "Thực tế đã chi ›" -> tải giao dịch chi trong tháng, tách rõ "Trong kế hoạch"
 *      và "Khoản chi ngoài kế hoạch" (chưa đặt ngân sách).
 */

import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertTriangle, ChevronRight, PiggyBank } from 'lucide-react'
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
// HÀM TIỆN ÍCH & BẢNG PHONG CÁCH TRẠNG THÁI NGÂN SÁCH
// ============================================================================

// Chuyển chuỗi ISO (YYYY-MM-DD) sang "DD/MM" để hiển thị ngắn gọn trong các modal chi tiết giao dịch
const formatShortDate = (isoDate) => {
  if (!isoDate) return ''
  const [, m, d] = isoDate.split('-')
  return `${d}/${m}`
}

// Ánh xạ trạng thái ngân sách do backend tính sang màu thanh tiến độ, màu badge và nhãn hiển thị
const STATUS_STYLE = {
  safe: { bar: 'bg-[#2D7A63] dark:bg-[#399B7E]', badge: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]', label: 'Trong kế hoạch' },
  warning: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Sắp vượt mức' },
  exceeded: { bar: 'bg-[#C93B3B] dark:bg-[#F06A6A]', badge: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]', label: 'Vượt kế hoạch' },
  over_income: { bar: 'bg-[#C93B3B] dark:bg-[#F06A6A]', badge: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]', label: 'Vượt thu nhập' },
  over_balance: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Vượt số dư' },
  plan_warning: { bar: 'bg-amber-500', badge: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300', label: 'Kế hoạch vượt thu' },
}

export default function Budgets() {
  // ==========================================================================
  // CONTEXT & STATE QUẢN LÝ NGÂN SÁCH / MODAL CHI TIẾT
  // ==========================================================================

  // Lấy tín hiệu refresh và hàm đồng bộ toàn cục từ AppLayout
  const { refreshKey, triggerRefresh } = useOutletContext()

  // Bộ chọn tháng/năm mặc định theo thời gian hiện tại
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  // Dữ liệu ngân sách tháng, danh sách danh mục chi (cho form đặt hạn mức) và cờ loading
  const [budgetData, setBudgetData] = useState(null)
  const [expenseCategories, setExpenseCategories] = useState([])
  const [loading, setLoading] = useState(true)

  // State cho Modal đặt/sửa ngân sách và hộp thoại xác nhận xóa
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState(null)
  const [deletingBudget, setDeletingBudget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Chi tiết khi bấm vào "Thu nhập tháng", "Tổng kế hoạch" hoặc "Thực tế đã chi"
  const [detailModal, setDetailModal] = useState(null) // 'income' | 'plan' | 'spent' | null
  // Lưu danh sách khoản chi trong tháng cho modal phân tích "Thực tế đã chi"
  const [monthExpenses, setMonthExpenses] = useState([])
  const [loadingExpenses, setLoadingExpenses] = useState(false)
  // Lưu danh sách khoản thu trong tháng cho modal phân tích "Thu nhập tháng"
  const [monthIncomes, setMonthIncomes] = useState([])
  const [loadingIncomes, setLoadingIncomes] = useState(false)

  // ==========================================================================
  // EFFECT TẢI DỮ LIỆU NGÂN SÁCH & DANH MỤC CHI
  // ==========================================================================

  // Tải đồng thời danh sách ngân sách của tháng/năm đang chọn và các danh mục chi tiêu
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

  // ==========================================================================
  // HÀM XỬ LÝ SỰ KIỆN
  // ==========================================================================

  // Chuyển sang tháng trước (-1) hoặc tháng sau (+1) và tự điều chỉnh năm khi qua mốc tháng 1/12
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

  // Mở modal đặt ngân sách mới
  const handleOpenAdd = () => {
    setEditingBudget(null)
    setIsModalOpen(true)
  }

  // Mở modal sửa hạn mức của một ngân sách có sẵn
  const handleOpenEdit = (budget) => {
    setEditingBudget(budget)
    setIsModalOpen(true)
  }

  // Khi bấm ô "Thực tế đã chi": tải tối đa 100 khoản chi trong tháng để phân tích theo từng danh mục
  const handleOpenSpentDetail = () => {
    setDetailModal('spent')
    setLoadingExpenses(true)
    transactionService
      .getAll({ month, year, type: 'expense', limit: 100 })
      .then((res) => setMonthExpenses(res?.transactions || []))
      .catch(() => setMonthExpenses([]))
      .finally(() => setLoadingExpenses(false))
  }

  // Khi bấm ô "Thu nhập tháng": tải các khoản thu trong tháng để gom nhóm nguồn thu
  const handleOpenIncomeDetail = () => {
    setDetailModal('income')
    setLoadingIncomes(true)
    transactionService
      .getAll({ month, year, type: 'income', limit: 100 })
      .then((res) => setMonthIncomes(res?.transactions || []))
      .catch(() => setMonthIncomes([]))
      .finally(() => setLoadingIncomes(false))
  }

  // Xác nhận xóa ngân sách đang chọn và đồng bộ lại toàn trang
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

  // ==========================================================================
  // DỮ LIỆU TÍNH TOÁN CHO TỔNG QUAN & CẢNH BÁO
  // ==========================================================================

  // Danh sách từng mục ngân sách trong tháng
  const budgets = budgetData?.budgets || []
  // Tổng hợp số liệu kế hoạch, thực chi, thu nhập, số dư và các cờ cảnh báo từ backend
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
  // Tập ID danh mục đã đặt ngân sách để BudgetModal lọc tránh đặt trùng trong cùng tháng
  const existingCategoryIds = budgets.map((b) => b.category_id)
  // Lọc danh sách các mục đã chi thực tế vượt quá hạn mức để hiện banner cảnh báo
  const exceededBudgets = budgets.filter((b) => b.status === 'exceeded')
  // Tính phần trăm tiến độ tổng kế hoạch (giới hạn tối đa 100% cho chiều rộng thanh bar)
  const totalPct =
    summary.totalLimit > 0 ? Math.min(100, (summary.totalSpent / summary.totalLimit) * 100) : 0

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <div className="space-y-5">
      {/* Header Kế hoạch ngân sách */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Ngân sách tháng</h2>
          <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-0.5">
            Kế hoạch chi tiêu tháng {month}/{year} — tự động đối chiếu với giao dịch thực tế & thu nhập
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#141E1B] px-2.5 py-1.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630]">
            <button
              onClick={() => changeMonth(-1)}
              className="px-2 py-0.5 hover:bg-[#EAF3F0] dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
            >
              ‹
            </button>
            <span className="text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC] min-w-[104px] text-center">
              Tháng {month}/{year}
            </span>
            <button
              onClick={() => changeMonth(1)}
              className="px-2 py-0.5 hover:bg-[#EAF3F0] dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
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
      </div>

      {/* Cảnh báo 1: Tổng kế hoạch đặt ra vượt quá thu nhập tháng */}
      {summary.planOverIncome && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#C93B3B] dark:text-[#F06A6A] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-[#C93B3B] dark:text-[#F06A6A]">
              Kế hoạch tháng đang vượt thu nhập {formatVND(summary.planOverIncomeAmount)}
            </p>
            <p className="text-xs text-[#6B4A4A] dark:text-[#E5B4B4] mt-0.5 tabular-nums">
              Tổng kế hoạch: <strong>{formatVND(summary.totalLimit)}</strong> · Thu nhập tháng {month}/{year}:{' '}
              <strong>{formatVND(summary.monthlyIncome)}</strong>
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo 2: Chưa vượt thu (thường do chưa ghi thu tháng này) nhưng kế hoạch vượt tổng số dư ví */}
      {!summary.planOverIncome && summary.planExceedsBalance && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-amber-800 dark:text-amber-300">
              Kế hoạch tháng đang vượt số dư ví {formatVND(summary.planExceedsBalanceAmount)}
            </p>
            <p className="text-xs text-amber-700/90 dark:text-amber-200/80 mt-0.5 tabular-nums">
              Tổng kế hoạch: <strong>{formatVND(summary.totalLimit)}</strong> · Tổng số dư hiện có:{' '}
              <strong>{formatVND(summary.totalBalance)}</strong> (chưa ghi thu nhập tháng {month}/{year})
            </p>
          </div>
        </div>
      )}

      {/* Cảnh báo 3: Liệt kê các danh mục đã chi thực tế vượt quá hạn mức tháng */}
      {exceededBudgets.length > 0 && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/60 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#C93B3B] dark:text-[#F06A6A] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-[#C93B3B] dark:text-[#F06A6A]">
              {exceededBudgets.length} mục đã chi vượt kế hoạch tháng
            </p>
            <p className="text-xs text-[#6B4A4A] dark:text-[#E5B4B4] mt-0.5 tabular-nums">
              {exceededBudgets
                .map((b) => `${b.category_name} (+${formatVND(Math.abs(b.remaining))})`)
                .join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Khối tổng quan kế hoạch & thực chi (gồm 3 ô bấm mở modal phân tích chi tiết + 1 ô còn lại) */}
      {budgets.length > 0 && (
        <div className="ledger-card p-5 rounded-2xl space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Ô 1: Thu nhập tháng -> bấm mở modal gom nhóm các khoản thu */}
            <button
              type="button"
              onClick={handleOpenIncomeDetail}
              className="text-left p-2.5 -m-1 rounded-xl hover:bg-[#F4F9F6] dark:hover:bg-[#1B2A25] transition group"
            >
              <p className="text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1] mb-1 flex items-center gap-1 group-hover:text-[#2D7A63] dark:group-hover:text-[#5CC9A7]">
                <span>Thu nhập tháng {month}</span>
                <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="text-lg font-bold text-[#2D7A63] dark:text-[#5CC9A7] tabular-nums">
                {formatVND(summary.monthlyIncome)}
              </p>
            </button>

            {/* Ô 2: Tổng kế hoạch -> bấm mở modal tỷ trọng phân bổ từng mục */}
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

            {/* Ô 3: Thực tế đã chi -> bấm mở modal đối chiếu khoản chi trong và ngoài kế hoạch */}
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

            {/* Ô 4: Phần còn lại hoặc số tiền vượt tổng kế hoạch */}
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

          {/* Thanh tiến độ tổng chi so với tổng hạn mức kế hoạch tháng */}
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
            // Lấy bộ màu theo trạng thái và giới hạn chiều rộng thanh bar ở mức 100%
            const style = STATUS_STYLE[b.status] || STATUS_STYLE.safe
            const barWidth = Math.min(100, b.percentage)
            return (
              <div key={b.id} className="ledger-card p-5 rounded-2xl space-y-4">
                {/* Đầu thẻ: Icon danh mục + Tên + Badge trạng thái + Nút Sửa/Xóa */}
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

                {/* Giữa thẻ: Số tiền đã chi / Hạn mức và thanh tiến độ */}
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

                {/* Chân thẻ: Còn lại + định mức chi mỗi ngày còn lại trong tháng, hoặc báo số tiền vượt hạn mức */}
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

      {/* Modal thêm mới / chỉnh sửa hạn mức ngân sách */}
      <BudgetModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        month={month}
        year={year}
        expenseCategories={expenseCategories}
        existingCategoryIds={existingCategoryIds}
        editingBudget={editingBudget}
        monthlyIncome={summary.monthlyIncome}
        totalLimit={summary.totalLimit}
        totalBalance={summary.totalBalance}
        onSuccess={triggerRefresh}
      />

      {/* Hộp thoại xác nhận xóa ngân sách */}
      <ConfirmDialog
        isOpen={Boolean(deletingBudget)}
        onClose={() => setDeletingBudget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Xóa ngân sách?"
        message={`Bạn có chắc muốn xóa hạn mức chi tiêu của danh mục "${deletingBudget?.category_name}" trong tháng ${month}/${year}?`}
      />

      {/* Modal chi tiết Thu nhập tháng */}
      <Modal
        isOpen={detailModal === 'income'}
        onClose={() => setDetailModal(null)}
        title={`Thu nhập tháng ${month}/${year}`}
        maxWidthClass="sm:max-w-lg"
      >
        {loadingIncomes ? (
          <Skeleton rows={3} />
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F6F8F7] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-[#6B8279] dark:text-[#93ABA1]">
                Tổng thu nhập ({monthIncomes.length} khoản)
              </span>
              <span className="text-base font-bold text-[#2D7A63] dark:text-[#5CC9A7]">
                +{formatVND(summary.monthlyIncome)}
              </span>
            </div>

            {monthIncomes.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
                Chưa có khoản thu nhập nào trong tháng {month}/{year}
              </p>
            ) : (
              (() => {
                // Gom nhóm các khoản thu nhập trong tháng theo danh mục để tính tổng và tỷ trọng
                const groupsMap = {}
                for (const tx of monthIncomes) {
                  const key = tx.category_id || 'other'
                  // Khởi tạo nhóm mới nếu danh mục chưa xuất hiện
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
                  // Cộng dồn số tiền và lưu giao dịch chi tiết vào nhóm
                  groupsMap[key].total += tx.amount
                  groupsMap[key].items.push(tx)
                }
                // Sắp xếp nguồn thu lớn nhất lên đầu
                const incomeGroups = Object.values(groupsMap).sort((a, b) => b.total - a.total)

                return (
                  <div className="space-y-3">
                    {incomeGroups.map((g) => {
                      // Tính phần trăm đóng góp của danh mục làm tròn 1 chữ số thập phân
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
                              <div
                                key={tx.id}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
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

      {/* Modal chi tiết Tổng kế hoạch tháng */}
      <Modal
        isOpen={detailModal === 'plan'}
        onClose={() => setDetailModal(null)}
        title={`Tổng kế hoạch tháng ${month}/${year}`}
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
                <span className="text-[#6B8279] dark:text-[#93ABA1]">So với thu nhập tháng</span>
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

          {/* Danh sách từng mục kế hoạch sắp xếp giảm dần theo hạn mức kèm thanh % phân bổ */}
          <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28]">
            {[...budgets]
              .sort((a, b) => b.amount_limit - a.amount_limit)
              .map((b) => {
                // Tính tỷ trọng % của mục này trên tổng kế hoạch tháng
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

      {/* Modal chi tiết Thực tế đã chi theo từng mục */}
      <Modal
        isOpen={detailModal === 'spent'}
        onClose={() => setDetailModal(null)}
        title={`Thực tế đã chi tháng ${month}/${year}`}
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
              // 1) Các danh mục đã đặt ngân sách và có phát sinh chi tiêu, sắp xếp giảm dần theo số tiền chi
              const spentBudgets = [...budgets]
                .filter((b) => b.spent > 0)
                .sort((a, b) => b.spent - a.spent)
              // 2) Tập ID các danh mục đã có trong kế hoạch ngân sách
              const budgetedCatIds = new Set(budgets.map((b) => b.category_id))
              // 3) Các giao dịch chi thuộc danh mục CHƯA đặt ngân sách (khoản chi ngoài kế hoạch)
              const unbudgetedTx = monthExpenses.filter((tx) => !budgetedCatIds.has(tx.category_id))

              if (spentBudgets.length === 0 && unbudgetedTx.length === 0) {
                return (
                  <p className="py-8 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
                    Chưa có khoản chi nào trong tháng {month}/{year}
                  </p>
                )
              }

              return (
                <div className="space-y-4">
                  {/* Phần A: Các khoản chi nằm trong danh mục kế hoạch ngân sách */}
                  {spentBudgets.length > 0 && (
                    <div className="space-y-3">
                      {spentBudgets.map((b) => {
                        // Lọc các giao dịch chi cụ thể thuộc danh mục ngân sách này
                        const catTx = monthExpenses.filter((tx) => tx.category_id === b.category_id)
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
                                  <div
                                    key={tx.id}
                                    className="flex items-center justify-between gap-2 text-xs"
                                  >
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

                  {/* Phần B: Các khoản chi thuộc danh mục chưa đặt ngân sách */}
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
