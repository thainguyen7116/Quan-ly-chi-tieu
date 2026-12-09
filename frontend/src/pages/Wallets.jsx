import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, ArrowLeftRight, Pencil, Trash2, Banknote, Landmark, Smartphone } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { walletService } from '../services/walletService'
import { formatVND } from '../utils/format'
import WalletModal from '../components/WalletModal'
import TransferModal from '../components/TransferModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Skeleton from '../components/ui/Skeleton'

const TYPE_META = {
  cash: { label: 'Tiền mặt', icon: Banknote },
  bank: { label: 'Ngân hàng', icon: Landmark },
  ewallet: { label: 'Ví điện tử', icon: Smartphone },
}

export default function Wallets() {
  const { user } = useAuth()
  const { refreshKey, triggerRefresh } = useOutletContext()
  const hideBalance = Boolean(user?.hide_balance)

  const [wallets, setWallets] = useState([])
  const [totalBalance, setTotalBalance] = useState(0)
  const [loading, setLoading] = useState(true)

  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false)
  const [editingWallet, setEditingWallet] = useState(null)
  const [isTransferOpen, setIsTransferOpen] = useState(false)

  const [deletingWallet, setDeletingWallet] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadWallets = () => {
    setLoading(true)
    walletService
      .getAll()
      .then((data) => {
        setWallets(data.wallets)
        setTotalBalance(data.totalBalance)
      })
      .catch(() => toast.error('Không tải được danh sách ví'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadWallets()
  }, [refreshKey])

  const handleOpenAdd = () => {
    setEditingWallet(null)
    setIsWalletModalOpen(true)
  }

  const handleOpenEdit = (wallet) => {
    setEditingWallet(wallet)
    setIsWalletModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!deletingWallet) return
    setDeleting(true)
    try {
      await walletService.remove(deletingWallet.id)
      toast.success('Đã xóa ví thành công')
      setDeletingWallet(null)
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa ví')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-800">Quản lý Ví</h2>
        <div className="flex items-center gap-2">
          {wallets.length >= 2 && (
            <button
              onClick={() => setIsTransferOpen(true)}
              className="px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-sm font-semibold flex items-center gap-2 transition"
            >
              <ArrowLeftRight className="w-4 h-4" />
              Chuyển tiền
            </button>
          )}
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center gap-2 transition"
          >
            <Plus className="w-4 h-4" />
            Thêm ví mới
          </button>
        </div>
      </div>

      {/* Thẻ Tổng tài sản */}
      <div className="bg-gradient-to-r from-teal-700 to-teal-600 text-white p-6 rounded-2xl shadow-sm">
        <p className="text-sm text-teal-100">Tổng tài sản hiện có ({wallets.length} ví)</p>
        <p className="text-3xl font-bold mt-1 tabular-nums">
          {hideBalance ? '•••••• đ' : formatVND(totalBalance)}
        </p>
      </div>

      {/* Danh sách thẻ ví */}
      {loading ? (
        <Skeleton rows={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {wallets.map((w) => {
            const meta = TYPE_META[w.type] || TYPE_META.cash
            const Icon = meta.icon
            return (
              <div
                key={w.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col justify-between hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: w.color || '#0D9488' }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-800">{w.name}</h3>
                      <span className="text-xs text-slate-400">{meta.label}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(w)}
                      className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                      title="Sửa ví"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeletingWallet(w)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      title="Xóa ví"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  <p className="text-xs text-slate-400">Số dư hiện tại</p>
                  <p
                    className={`text-xl font-bold mt-0.5 tabular-nums ${
                      !hideBalance && w.balance < 0 ? 'text-red-600' : 'text-slate-800'
                    }`}
                  >
                    {hideBalance ? '•••••• đ' : formatVND(w.balance)}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        editingWallet={editingWallet}
        onSuccess={triggerRefresh}
      />

      <TransferModal
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        wallets={wallets}
        onSuccess={triggerRefresh}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingWallet)}
        onClose={() => setDeletingWallet(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Xóa ví?"
        message={`Bạn có chắc muốn xóa ví "${deletingWallet?.name}"? Chỉ có thể xóa ví chưa phát sinh giao dịch.`}
      />
    </div>
  )
}