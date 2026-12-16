/**
 * ============================================================================
 * Transactions.jsx — Trang Sổ giao dịch chi tiết (Route `/transactions`)
 * ============================================================================
 * Luồng dữ liệu & lọc:
 *  - Tải danh sách Ví & Danh mục làm dữ liệu cho dropdown bộ lọc.
 *  - Ô tìm kiếm đi qua `useDebounce(searchInput, 300)` để tránh gọi API liên tục khi gõ.
 *  - Nếu người dùng chọn khoảng ngày (`startDate` / `endDate`) thì lọc theo khoảng ngày;
 *    ngược lại mặc định lọc theo `month/year` của bộ chuyển tháng.
 *  - Khi bất kỳ điều kiện lọc nào thay đổi -> tự reset về trang 1 (`page = 1`).
 *  - Giao dịch tải về được gom nhóm theo ngày (`groupedByDate`) kèm tổng thu/chi từng ngày.
 *  - Bấm Sửa mở `TransactionModal` dùng chung của `AppLayout`; bấm Xóa gọi API xóa
 *    (backend tự hoàn lại số dư ví) rồi kích hoạt `triggerRefresh()`.
 */

import { useEffect, useState, useMemo, useRef } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ReceiptText, Search, SlidersHorizontal, X, Calendar } from 'lucide-react'
import { transactionService } from '../services/transactionService'
import { walletService } from '../services/walletService'
import { categoryService } from '../services/categoryService'
import { useDebounce } from '../hooks/useDebounce'
import { formatVND, formatDateHeader } from '../utils/format'
import { CategoryBadge } from '../utils/categoryIcons'
import Skeleton from '../components/ui/Skeleton'
import EmptyState from '../components/ui/EmptyState'
import ConfirmDialog from '../components/ui/ConfirmDialog'

// ============================================================================
// HÀM TIỆN ÍCH ĐỊNH DẠNG NGÀY
// ============================================================================

// Chuyển chuỗi ISO (YYYY-MM-DD) sang định dạng "DD/MM/YYYY" để hiển thị trên nút chọn ngày
const formatDisplayDate = (isoDate) => {
  if (!isoDate) return 'Chọn ngày'
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

export default function Transactions() {
  // ==========================================================================
  // CONTEXT, STATE & REF
  // ==========================================================================

  // Lấy các callback mở modal thêm/sửa và tín hiệu đồng bộ dữ liệu từ AppLayout
  const { openAddModal, openEditModal, refreshKey, triggerRefresh } = useOutletContext()

  // Bộ chọn tháng/năm mặc định theo ngày hiện tại
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  // Nhóm state điều khiển khung lọc mở rộng, tìm kiếm (debounce 300ms) và phân trang
  const [showFilters, setShowFilters] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebounce(searchInput, 300)
  const [filterType, setFilterType] = useState('')
  const [filterWalletId, setFilterWalletId] = useState('')
  const [filterCategoryId, setFilterCategoryId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)

  // Ref trỏ tới 2 thẻ input[type="date"] ẩn (sr-only) để gọi hàm mở date picker gốc bằng code
  const startRef = useRef(null)
  const endRef = useRef(null)

  // Nhóm state lưu dữ liệu tải về từ API (danh sách giao dịch, tổng hợp thu/chi, phân trang, nguồn lọc)
  const [transactions, setTransactions] = useState([])
  const [summary, setSummary] = useState({ totalIncome: 0, totalExpense: 0 })
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [wallets, setWallets] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  // State phục vụ hộp thoại xác nhận xóa giao dịch
  const [deletingTx, setDeletingTx] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // ==========================================================================
  // EFFECT TẢI & ĐỒNG BỘ DỮ LIỆU
  // ==========================================================================

  // Tải song song danh sách Ví và Danh mục để đổ dữ liệu vào dropdown bộ lọc
  useEffect(() => {
    Promise.all([walletService.getAll(), categoryService.getAll()])
      .then(([wInfo, catList]) => {
        setWallets(wInfo.wallets)
        setCategories(catList)
      })
      .catch(() => {})
  }, [refreshKey])

  // Reset về trang 1 mỗi khi người dùng thay đổi tháng hoặc bất kỳ tiêu chí lọc nào
  useEffect(() => {
    setPage(1)
  }, [month, year, debouncedSearch, filterType, filterWalletId, filterCategoryId, startDate, endDate])

  // Gọi API danh sách giao dịch (ưu tiên khoảng ngày nếu có chọn, nếu không thì lọc theo tháng/năm)
  useEffect(() => {
    setLoading(true)
    // Đóng gói tham số query, chỉ gửi các bộ lọc đang có giá trị (undefined sẽ bị axios bỏ qua)
    const params = {
      page,
      limit: 20,
      search: debouncedSearch || undefined,
      type: filterType || undefined,
      walletId: filterWalletId || undefined,
      categoryId: filterCategoryId || undefined,
    }

    // Nếu người dùng nhập Từ ngày hoặc Đến ngày -> bỏ bộ lọc tháng/năm và lọc theo khoảng ngày
    if (startDate || endDate) {
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate
    } else {
      // Ngược lại lọc mặc định theo tháng/năm đang chọn
      params.month = month
      params.year = year
    }

    transactionService
      .getAll(params)
      .then((data) => {
        // Cập nhật danh sách giao dịch trang hiện tại, tổng hợp thu/chi và thông tin phân trang
        setTransactions(data.transactions)
        setSummary(data.summary)
        setPagination(data.pagination)
      })
      .catch(() => toast.error('Không tải được danh sách giao dịch'))
      .finally(() => setLoading(false))
  }, [month, year, debouncedSearch, filterType, filterWalletId, filterCategoryId, startDate, endDate, page, refreshKey])

  // ==========================================================================
  // DỮ LIỆU TÍNH TOÁN & HÀM XỬ LÝ SỰ KIỆN
  // ==========================================================================

  // Cờ đánh dấu đang có ít nhất một tiêu chí tìm kiếm hoặc lọc được kích hoạt
  const hasActiveFilter = Boolean(
    searchInput || filterType || filterWalletId || filterCategoryId || startDate || endDate
  )

  // Xóa sạch mọi điều kiện tìm kiếm/lọc về trạng thái mặc định
  const resetFilters = () => {
    setSearchInput('')
    setFilterType('')
    setFilterWalletId('')
    setFilterCategoryId('')
    setStartDate('')
    setEndDate('')
  }

  // Gom danh sách giao dịch phẳng theo từng ngày để hiển thị dạng sổ kế toán hằng ngày
  const groupedByDate = useMemo(() => {
    const groups = {}
    for (const tx of transactions) {
      // Tạo bucket mới cho ngày chưa xuất hiện
      if (!groups[tx.transaction_date]) {
        groups[tx.transaction_date] = { date: tx.transaction_date, items: [], income: 0, expense: 0 }
      }
      // Đưa giao dịch vào đúng ngày
      groups[tx.transaction_date].items.push(tx)
      // Cộng dồn tổng thu hoặc tổng chi của riêng ngày đó (bỏ qua giao dịch transfer)
      if (tx.type === 'income') groups[tx.transaction_date].income += tx.amount
      else if (tx.type === 'expense') groups[tx.transaction_date].expense += tx.amount
    }
    return Object.values(groups)
  }, [transactions])

  // Điều hướng chuyển tháng (delta = -1 lùi 1 tháng, +1 tiến 1 tháng) kèm xử lý cuộn năm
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

  // Xác nhận xóa giao dịch đang chọn (backend tự hoàn lại số dư ví liên quan)
  const handleConfirmDelete = async () => {
    if (!deletingTx) return
    setDeleting(true)
    try {
      // Gọi API xóa và hiển thị thông báo trả về từ server
      const res = await transactionService.remove(deletingTx.id)
      toast.success(res.message || 'Đã xóa giao dịch và hoàn lại số dư ví')
      setDeletingTx(null)
      // Kích hoạt tải lại toàn cục để cập nhật sổ giao dịch, số dư ví và tổng quan
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa thất bại')
    } finally {
      setDeleting(false)
    }
  }

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <div className="space-y-4">
      {/* Header Sổ giao dịch sáng sủa */}
      <section className="ledger-card rounded-2xl px-6 py-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#182920] dark:text-[#E7F0EC]">Sổ giao dịch</h2>
          <p className="text-xs text-[#6B8074] dark:text-[#93ABA1] mt-0.5">
            Theo dõi và tìm kiếm chi tiết các khoản thu chi hằng ngày
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Đường dẫn nhanh sang trang Quản lý danh mục */}
          <Link
            to="/categories"
            className="px-3.5 py-2 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] hover:bg-[#DCEBE5] dark:hover:bg-[#1F3D33] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs font-bold text-[#236350] dark:text-[#6EE7B7] transition"
          >
            Quản lý danh mục
          </Link>

          {/* Bộ chuyển tháng: chỉ hiển thị khi người dùng không lọc theo khoảng ngày cụ thể */}
          {!startDate && !endDate && (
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
          )}
        </div>
      </section>

      {/* Thanh tìm kiếm + Nút bật bộ lọc */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B8279] dark:text-[#8CA49A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo ghi chú hoặc tên danh mục..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-sm text-[#1F2E29] dark:text-[#E7F0EC] placeholder:text-[#7E968C] focus:outline-none focus:border-[#2D7A63]"
          />
          {searchInput && (
            <button
              onClick={() => setSearchInput('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B8279] dark:text-[#93ABA1] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          onClick={() => setShowFilters((v) => !v)}
          className={`px-4 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-2 transition ${
            showFilters || hasActiveFilter
              ? 'bg-[#2D7A63] border-[#2D7A63] text-white'
              : 'bg-white dark:bg-[#141E1B] border-[#DCE7E2] dark:border-[#253630] text-[#1F2E29] dark:text-[#E7F0EC] hover:bg-[#F6F8F7] dark:hover:bg-[#1B2823]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span className="hidden sm:inline">Bộ lọc</span>
        </button>
      </div>

      {/* Khung bộ lọc mở rộng: Loại giao dịch, Ví, Danh mục và khoảng ngày */}
      {showFilters && (
        <div className="ledger-card p-4 rounded-2xl space-y-3">
          {/* Hàng 1: 3 dropdown lọc theo loại, ví và danh mục */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5E5547] dark:text-[#93ABA1] mb-1">Loại giao dịch</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD3C1] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#13263B] dark:text-[#E7F0EC] focus:outline-none focus:border-[#13263B] dark:focus:border-[#5CC9A7]"
              >
                <option value="">Tất cả loại</option>
                <option value="expense">Chi tiêu</option>
                <option value="income">Thu nhập</option>
                <option value="transfer">Chuyển ví</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5E5547] dark:text-[#93ABA1] mb-1">Ví / Nguồn tiền</label>
              <select
                value={filterWalletId}
                onChange={(e) => setFilterWalletId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD3C1] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#13263B] dark:text-[#E7F0EC] focus:outline-none focus:border-[#13263B] dark:focus:border-[#5CC9A7]"
              >
                <option value="">Tất cả ví</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5E5547] dark:text-[#93ABA1] mb-1">Danh mục</label>
              <select
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD3C1] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#13263B] dark:text-[#E7F0EC] focus:outline-none focus:border-[#13263B] dark:focus:border-[#5CC9A7]"
              >
                <option value="">Tất cả danh mục</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Hàng 2: Chọn khoảng Từ ngày - Đến ngày (phủ input date trong suốt toàn ô để mở lịch mượt trên cả mobile & desktop) + Nút đặt lại */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-bold text-[#5E5547] dark:text-[#93ABA1] mb-1">Từ ngày</label>
              <div className="relative flex items-center justify-between px-3 py-2 rounded-xl border border-[#DDD3C1] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#13263B] dark:text-[#E7F0EC] cursor-pointer hover:border-[#13263B] dark:hover:border-[#5CC9A7] tabular-nums">
                <span>{formatDisplayDate(startDate)}</span>
                <Calendar className="w-4 h-4 text-[#7C7160] dark:text-[#8CA49A] shrink-0" />
                <input
                  ref={startRef}
                  type="date"
                  aria-label="Từ ngày"
                  value={startDate}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.()
                    } catch {
                      // iOS Safari tự mở lịch sẵn
                    }
                  }}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5E5547] dark:text-[#93ABA1] mb-1">Đến ngày</label>
              <div className="relative flex items-center justify-between px-3 py-2 rounded-xl border border-[#DDD3C1] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#13263B] dark:text-[#E7F0EC] cursor-pointer hover:border-[#13263B] dark:hover:border-[#5CC9A7] tabular-nums">
                <span>{formatDisplayDate(endDate)}</span>
                <Calendar className="w-4 h-4 text-[#7C7160] dark:text-[#8CA49A] shrink-0" />
                <input
                  ref={endRef}
                  type="date"
                  aria-label="Đến ngày"
                  value={endDate}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.()
                    } catch {
                      // iOS Safari tự mở lịch sẵn
                    }
                  }}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>

            {hasActiveFilter && (
              <button
                onClick={resetFilters}
                className="col-span-2 sm:col-span-1 py-2 px-3 rounded-xl text-xs font-bold text-[#9E2A2B] dark:text-[#F06A6A] bg-rose-50 dark:bg-red-950/40 hover:bg-rose-100 dark:hover:bg-red-950/60 border border-rose-200 dark:border-red-900/50 transition"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        </div>
      )}

      {/* Dải tổng hợp Thu / Chi */}
      <div className="ledger-card px-4 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-sm">
        <span className="text-[#5E5547] dark:text-[#93ABA1]">
          Tìm thấy <strong className="text-[#13263B] dark:text-[#E7F0EC]">{pagination.total}</strong> giao dịch
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[#5E5547] dark:text-[#93ABA1]">
            Thu:
            <strong className="font-bold text-[#1B5E3F] dark:text-[#5CC9A7] tabular-nums">
              +{formatVND(summary.totalIncome)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#5E5547] dark:text-[#93ABA1]">
            Chi:
            <strong className="font-bold text-[#9E2A2B] dark:text-[#F06A6A] tabular-nums">
              -{formatVND(summary.totalExpense)}
            </strong>
          </span>
        </div>
      </div>

      {/* Danh sách giao dịch gom nhóm theo ngày */}
      {loading ? (
        <Skeleton rows={4} />
      ) : groupedByDate.length === 0 ? (
        /* Trạng thái trống: đổi nội dung và hành động tùy theo đang có bộ lọc hay không */
        <EmptyState
          icon={ReceiptText}
          title="Không có giao dịch nào"
          description={
            hasActiveFilter
              ? 'Không tìm thấy giao dịch khớp với bộ lọc hiện tại.'
              : `Chưa có khoản thu chi nào trong tháng ${month}/${year}.`
          }
          actionLabel={hasActiveFilter ? 'Xóa bộ lọc' : '+ Ghi giao dịch ngay'}
          onAction={hasActiveFilter ? resetFilters : openAddModal}
        />
      ) : (
        <div className="space-y-4">
          {/* Render từng thẻ ngày gồm header tổng thu/chi trong ngày và danh sách các giao dịch */}
          {groupedByDate.map((group) => (
            <div key={group.date} className="ledger-card rounded-2xl overflow-hidden">
              {/* Tiêu đề nhóm ngày + Tổng thu / Tổng chi phát sinh trong ngày */}
              <div className="px-4 py-2.5 bg-[#F6F8F7] dark:bg-[#192622] border-b border-[#E4ECE8] dark:border-[#253630] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#1F2E29] dark:text-[#E7F0EC]">{formatDateHeader(group.date)}</span>
                <div className="flex items-center gap-3 tabular-nums">
                  {group.income > 0 && (
                    <span className="text-[#2D7A63] dark:text-[#5CC9A7] font-bold">+{formatVND(group.income)}</span>
                  )}
                  {group.expense > 0 && (
                    <span className="text-[#C93B3B] dark:text-[#F06A6A] font-bold">-{formatVND(group.expense)}</span>
                  )}
                </div>
              </div>

              {/* Danh sách từng dòng giao dịch trong ngày */}
              <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28]">
                {group.items.map((tx) => {
                  // Xác định giao dịch chuyển ví để điều chỉnh nhãn, màu chữ và quyền sửa
                  const isTransfer = tx.type === 'transfer'
                  return (
                    <div
                      key={tx.id}
                      className="px-4 py-3.5 flex items-start sm:items-center gap-3 hover:bg-[#F8FAF9] dark:hover:bg-[#192622] transition"
                    >
                      {/* Biểu tượng danh mục / biểu tượng chuyển ví */}
                      <CategoryBadge
                        icon={tx.category_icon}
                        color={tx.category_color}
                        size="lg"
                        isTransfer={isTransfer}
                      />

                      {/* Tên danh mục, tên ví và ghi chú giao dịch */}
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-bold text-[#1F2E29] dark:text-[#E7F0EC] leading-snug break-words">
                          {isTransfer ? 'Chuyển tiền giữa các ví' : tx.category_name || 'Chưa phân loại'}
                        </p>
                        <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] leading-snug break-words mt-0.5">
                          {tx.wallet_name}
                          {tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>

                      {/* Số tiền hiển thị dấu +/- và màu phân loại */}
                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm sm:text-[15px] font-bold tabular-nums ${
                            isTransfer
                              ? 'text-blue-600 dark:text-blue-400'
                              : tx.type === 'income'
                              ? 'text-[#2D7A63] dark:text-[#5CC9A7]'
                              : 'text-[#C93B3B] dark:text-[#F06A6A]'
                          }`}
                        >
                          {isTransfer ? '' : tx.type === 'income' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </p>
                      </div>

                      {/* Nhóm nút thao tác: giao dịch chuyển ví chỉ hiện nút Xóa (hoàn tác) ở phía bản ghi gốc có to_wallet_id */}
                      {(!isTransfer || tx.to_wallet_id) && (
                        <div className="flex items-center gap-1 shrink-0">
                          {!isTransfer && (
                            <button
                              onClick={() => openEditModal(tx)}
                              className="px-2 py-1 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] rounded-lg"
                            >
                              Sửa
                            </button>
                          )}
                          <button
                            onClick={() => setDeletingTx(tx)}
                            className="px-2 py-1 text-xs font-semibold text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                          >
                            Xóa
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          {/* Điều khiển phân trang: chỉ hiển thị khi kết quả nhiều hơn 1 trang */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-4 py-2 rounded-xl bg-[#FFFDF8] dark:bg-[#141E1B] border border-[#DDD3C1] dark:border-[#253630] text-xs font-bold text-[#13263B] dark:text-[#E7F0EC] disabled:opacity-40 hover:bg-[#FAF6EE] dark:hover:bg-[#1B2823]"
              >
                Trang trước
              </button>
              <span className="text-xs font-semibold text-[#5E5547] dark:text-[#93ABA1]">
                Trang {pagination.page} / {pagination.totalPages}
              </span>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-4 py-2 rounded-xl bg-[#FFFDF8] dark:bg-[#141E1B] border border-[#DDD3C1] dark:border-[#253630] text-xs font-bold text-[#13263B] dark:text-[#E7F0EC] disabled:opacity-40 hover:bg-[#FAF6EE] dark:hover:bg-[#1B2823]"
              >
                Trang sau
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hộp thoại xác nhận xóa giao dịch hoặc hoàn tác chuyển ví */}
      <ConfirmDialog
        isOpen={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={deletingTx?.type === 'transfer' ? 'Hoàn tác chuyển ví?' : 'Xóa giao dịch?'}
        message={
          deletingTx?.type === 'transfer'
            ? `Bạn có chắc muốn xóa giao dịch chuyển ví (${formatVND(deletingTx?.amount)})? Số dư của cả 2 ví sẽ tự động được hoàn lại.`
            : `Bạn có chắc muốn xóa khoản ${deletingTx?.category_name} (${formatVND(deletingTx?.amount)})? Số dư ví sẽ tự động được hoàn lại.`
        }
      />
    </div>
  )
}
