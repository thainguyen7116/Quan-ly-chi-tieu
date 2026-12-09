import { useEffect, useState, useMemo, useRef } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  ReceiptText, Trash2, Pencil, ChevronLeft, ChevronRight,
  Search, SlidersHorizontal, X, Calendar, ArrowLeftRight, Tags, Download,
} from 'lucide-react'
import { transactionService } from '../services/transactionService'
import { walletService } from '../services/walletService'
import { categoryService } from '../services/categoryService'
import { useDebounce } from '../hooks/useDebounce'
import { formatVND, formatDateHeader } from '../utils/format'
import { CategoryIcon } from '../utils/categoryIcons'
import Skeleton from '../components/ui/Skeleton'
import EmptyState from '../components/ui/EmptyState'
import ConfirmDialog from '../components/ui/ConfirmDialog'

const formatDisplayDate = (isoDate) => {
  if (!isoDate) return 'Chọn ngày'
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

export default function Transactions() {
  const { openAddModal, openEditModal, refreshKey, triggerRefresh } = useOutletContext()

  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  // State bộ lọc nâng cao
  const [showFilters, setShowFilters] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebounce(searchInput, 300)
  const [filterType, setFilterType] = useState('')
  const [filterWalletId, setFilterWalletId] = useState('')
  const [filterCategoryId, setFilterCategoryId] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)

  const startRef = useRef(null)
  const endRef = useRef(null)

  // Dữ liệu từ API
  const [transactions, setTransactions] = useState([])
  const [summary, setSummary] = useState({ totalIncome: 0, totalExpense: 0 })
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [wallets, setWallets] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)

  const [deletingTx, setDeletingTx] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Tải danh sách ví & danh mục cho dropdown lọc
  useEffect(() => {
    Promise.all([walletService.getAll(), categoryService.getAll()])
      .then(([wInfo, catList]) => {
        setWallets(wInfo.wallets)
        setCategories(catList)
      })
      .catch(() => {})
  }, [refreshKey])

  // Reset về trang 1 mỗi khi đổi điều kiện lọc
  useEffect(() => {
    setPage(1)
  }, [month, year, debouncedSearch, filterType, filterWalletId, filterCategoryId, startDate, endDate])

  // Gọi API danh sách giao dịch
  useEffect(() => {
    setLoading(true)
    const params = {
      page,
      limit: 20,
      search: debouncedSearch || undefined,
      type: filterType || undefined,
      walletId: filterWalletId || undefined,
      categoryId: filterCategoryId || undefined,
    }

    if (startDate || endDate) {
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate
    } else {
      params.month = month
      params.year = year
    }

    transactionService
      .getAll(params)
      .then((data) => {
        setTransactions(data.transactions)
        setSummary(data.summary)
        setPagination(data.pagination)
      })
      .catch(() => toast.error('Không tải được danh sách giao dịch'))
      .finally(() => setLoading(false))
  }, [month, year, debouncedSearch, filterType, filterWalletId, filterCategoryId, startDate, endDate, page, refreshKey])

  const hasActiveFilter = Boolean(
    searchInput || filterType || filterWalletId || filterCategoryId || startDate || endDate
  )

  const resetFilters = () => {
    setSearchInput('')
    setFilterType('')
    setFilterWalletId('')
    setFilterCategoryId('')
    setStartDate('')
    setEndDate('')
  }

  // Gom nhóm giao dịch theo ngày
  const groupedByDate = useMemo(() => {
    const groups = {}
    for (const tx of transactions) {
      if (!groups[tx.transaction_date]) {
        groups[tx.transaction_date] = { date: tx.transaction_date, items: [], income: 0, expense: 0 }
      }
      groups[tx.transaction_date].items.push(tx)
      if (tx.type === 'income') groups[tx.transaction_date].income += tx.amount
      else if (tx.type === 'expense') groups[tx.transaction_date].expense += tx.amount
    }
    return Object.values(groups)
  }, [transactions])

  const changeMonth = (delta) => {
    let m = month + delta
    let y = year
    if (m < 1) { m = 12; y -= 1 }
    if (m > 12) { m = 1; y += 1 }
    setMonth(m)
    setYear(y)
  }

  const handleConfirmDelete = async () => {
    if (!deletingTx) return
    setDeleting(true)
    try {
      const res = await transactionService.remove(deletingTx.id)
      toast.success(res.message || 'Đã xóa giao dịch và hoàn lại số dư ví')
      setDeletingTx(null)
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa thất bại')
    } finally {
      setDeleting(false)
    }
  }

  const handleExportMonthCsv = async () => {
    try {
      const res = await transactionService.exportFile({ format: 'csv', month, year })
      const url = window.URL.createObjectURL(res.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `so-giao-dich-${year}-${String(month).padStart(2, '0')}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Đã xuất file CSV')
    } catch {
      toast.error('Không xuất được file CSV')
    }
  }

  return (
    <div className="space-y-4">
      {/* Header + Bộ chọn tháng */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-800">Sổ giao dịch</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/categories"
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition"
          >
            <Tags className="w-3.5 h-3.5 text-teal-600" />
            Danh mục
          </Link>
          <button
            type="button"
            onClick={handleExportMonthCsv}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition"
            title="Xuất CSV tháng đang xem"
          >
            <Download className="w-3.5 h-3.5 text-teal-600" />
            Xuất CSV
          </button>
          {!startDate && !endDate && (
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
          )}
        </div>
      </div>

      {/* Thanh tìm kiếm + Nút bật bộ lọc */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo ghi chú hoặc danh mục..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
          />
          {searchInput && (
            <button
              onClick={() => setSearchInput('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          onClick={() => setShowFilters((v) => !v)}
          className={`px-3.5 py-2.5 rounded-xl border text-sm font-medium flex items-center gap-2 transition ${
            showFilters || hasActiveFilter
              ? 'bg-teal-50 border-teal-200 text-teal-700'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span className="hidden sm:inline">Bộ lọc</span>
        </button>
      </div>

      {/* Khung bộ lọc mở rộng */}
      {showFilters && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Loại giao dịch</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
              >
                <option value="">Tất cả loại</option>
                <option value="expense">Chi tiêu</option>
                <option value="income">Thu nhập</option>
                <option value="transfer">Chuyển ví</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Ví / Nguồn tiền</label>
              <select
                value={filterWalletId}
                onChange={(e) => setFilterWalletId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
              >
                <option value="">Tất cả ví</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Danh mục</label>
              <select
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
              >
                <option value="">Tất cả danh mục</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Từ ngày</label>
              <div
                onClick={() => startRef.current?.showPicker?.()}
                className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 cursor-pointer hover:border-teal-600 tabular-nums"
              >
                <span>{formatDisplayDate(startDate)}</span>
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  ref={startRef}
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="sr-only"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Đến ngày</label>
              <div
                onClick={() => endRef.current?.showPicker?.()}
                className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 cursor-pointer hover:border-teal-600 tabular-nums"
              >
                <span>{formatDisplayDate(endDate)}</span>
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  ref={endRef}
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="sr-only"
                />
              </div>
            </div>

            {hasActiveFilter && (
              <button
                onClick={resetFilters}
                className="col-span-2 sm:col-span-1 py-2 px-3 rounded-xl text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        </div>
      )}

      {/* Dải tổng hợp Thu / Chi của kết quả đang lọc */}
      <div className="bg-white px-4 py-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <span className="text-slate-500">
          Tìm thấy <strong className="text-slate-800">{pagination.total}</strong> giao dịch
        </span>
        <div className="flex gap-4 tabular-nums">
          <span className="text-slate-500">
            Thu: <strong className="text-green-600">+{formatVND(summary.totalIncome)}</strong>
          </span>
          <span className="text-slate-500">
            Chi: <strong className="text-red-600">-{formatVND(summary.totalExpense)}</strong>
          </span>
        </div>
      </div>

      {/* Danh sách giao dịch gom nhóm theo ngày */}
      {loading ? (
        <Skeleton rows={4} />
      ) : groupedByDate.length === 0 ? (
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
          {groupedByDate.map((group) => (
            <div key={group.date} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{formatDateHeader(group.date)}</span>
                <div className="flex gap-3 tabular-nums">
                  {group.income > 0 && <span className="text-green-600 font-medium">+{formatVND(group.income)}</span>}
                  {group.expense > 0 && <span className="text-red-600 font-medium">-{formatVND(group.expense)}</span>}
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((tx) => {
                  const isTransfer = tx.type === 'transfer'
                  return (
                    <div
                      key={tx.id}
                      className="px-4 py-3 flex items-start sm:items-center gap-3 hover:bg-slate-50 transition"
                    >
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: isTransfer ? '#2563EB' : tx.category_color || '#64748B' }}
                      >
                        {isTransfer ? (
                          <ArrowLeftRight className="w-5 h-5" />
                        ) : (
                          <CategoryIcon name={tx.category_icon} className="w-5 h-5" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800 leading-snug break-words">
                          {isTransfer ? 'Chuyển tiền giữa các ví' : tx.category_name || 'Chưa phân loại'}
                        </p>
                        <p className="text-xs text-slate-500 leading-snug break-words mt-0.5">
                          {tx.wallet_name}{tx.note ? ` • ${tx.note}` : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            isTransfer
                              ? 'text-blue-600'
                              : tx.type === 'income'
                              ? 'text-green-600'
                              : 'text-red-600'
                          }`}
                        >
                          {isTransfer ? '' : tx.type === 'income' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </p>
                      </div>

                      {(!isTransfer || tx.to_wallet_id) && (
                        <div className="flex items-center gap-1 shrink-0">
                          {!isTransfer && (
                            <button
                              onClick={() => openEditModal(tx)}
                              className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                              title="Sửa"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setDeletingTx(tx)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                            title={isTransfer ? 'Hoàn tác chuyển ví' : 'Xóa'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          {/* Điều hướng phân trang */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 disabled:opacity-40 hover:bg-slate-50"
              >
                Trang trước
              </button>
              <span className="text-xs font-medium text-slate-600">
                Trang {pagination.page} / {pagination.totalPages}
              </span>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 disabled:opacity-40 hover:bg-slate-50"
              >
                Trang sau
              </button>
            </div>
          )}
        </div>
      )}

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