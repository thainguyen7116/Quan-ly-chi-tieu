import { useEffect, useState, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ReceiptText, Trash2, Pencil, ChevronLeft, ChevronRight } from 'lucide-react'
import { transactionService } from '../services/transactionService'
import { walletService } from '../services/walletService'
import { formatVND, formatDateHeader } from '../utils/format'
import { CategoryIcon } from '../utils/categoryIcons'
import Skeleton from '../components/ui/Skeleton'
import EmptyState from '../components/ui/EmptyState'
import ConfirmDialog from '../components/ui/ConfirmDialog'

export default function Transactions() {
  const { openAddModal, openEditModal, refreshKey, triggerRefresh } = useOutletContext()

  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const [transactions, setTransactions] = useState([])
  const [walletInfo, setWalletInfo] = useState({ wallets: [], totalBalance: 0 })
  const [loading, setLoading] = useState(true)

  const [deletingTx, setDeletingTx] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      transactionService.getAll({ month, year }),
      walletService.getAll(),
    ])
      .then(([txList, wInfo]) => {
        setTransactions(txList)
        setWalletInfo(wInfo)
      })
      .catch(() => toast.error('Không tải được danh sách giao dịch'))
      .finally(() => setLoading(false))
  }, [month, year, refreshKey])

  // Gom nhóm giao dịch theo ngày
  const groupedByDate = useMemo(() => {
    const groups = {}
    for (const tx of transactions) {
      if (!groups[tx.transaction_date]) {
        groups[tx.transaction_date] = { date: tx.transaction_date, items: [], income: 0, expense: 0 }
      }
      groups[tx.transaction_date].items.push(tx)
      if (tx.type === 'income') groups[tx.transaction_date].income += tx.amount
      else groups[tx.transaction_date].expense += tx.amount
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
      await transactionService.remove(deletingTx.id)
      toast.success('Đã xóa giao dịch và hoàn lại số dư ví')
      setDeletingTx(null)
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa thất bại')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Bộ chọn tháng */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-800">Sổ giao dịch</h2>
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
      </div>

      {/* Thanh tóm tắt số dư các ví hiện tại */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {walletInfo.wallets.map((w) => (
          <div key={w.id} className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <p className="text-xs text-slate-500">{w.name}</p>
            <p className="text-base font-bold text-slate-800 mt-0.5 tabular-nums">
              {formatVND(w.balance)}
            </p>
          </div>
        ))}
      </div>

      {/* Danh sách giao dịch gom nhóm theo ngày */}
      {loading ? (
        <Skeleton rows={4} />
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={`Chưa có giao dịch tháng ${month}/${year}`}
          description="Chưa có khoản thu chi nào trong tháng này."
          actionLabel="+ Thêm giao dịch"
          onAction={openAddModal}
        />
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group) => (
            <div key={group.date} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              {/* Header của từng ngày */}
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">{formatDateHeader(group.date)}</span>
                <div className="flex gap-3 tabular-nums">
                  {group.income > 0 && <span className="text-green-600 font-medium">+{formatVND(group.income)}</span>}
                  {group.expense > 0 && <span className="text-red-600 font-medium">-{formatVND(group.expense)}</span>}
                </div>
              </div>

              {/* Các giao dịch trong ngày */}
              <div className="divide-y divide-slate-100">
                {group.items.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-4 py-3 flex items-start sm:items-center gap-3 hover:bg-slate-50 transition"
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: tx.category_color || '#64748B' }}
                    >
                      <CategoryIcon name={tx.category_icon} className="w-5 h-5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-800 leading-snug break-words">
                        {tx.category_name || 'Chưa phân loại'}
                      </p>
                      <p className="text-xs text-slate-500 leading-snug break-words mt-0.5">
                        {tx.wallet_name}{tx.note ? ` • ${tx.note}` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          tx.type === 'income' ? 'text-green-600' : 'text-red-600'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}{formatVND(tx.amount)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => openEditModal(tx)}
                        className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                        title="Sửa"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeletingTx(tx)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                        title="Xóa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Hộp thoại xác nhận xóa */}
      <ConfirmDialog
        isOpen={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Xóa giao dịch?"
        message={`Bạn có chắc muốn xóa khoản ${deletingTx?.category_name} (${formatVND(deletingTx?.amount)})? Số dư ví sẽ tự động được hoàn lại.`}
      />
    </div>
  )
}