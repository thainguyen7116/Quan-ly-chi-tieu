import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, ArrowsLeftRight, PencilSimple, Trash, Money, Bank, DeviceMobile } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { walletService } from '../services/walletService'
import { formatVND } from '../utils/format'
import WalletModal from '../components/WalletModal'
import TransferModal from '../components/TransferModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Skeleton from '../components/ui/Skeleton'

const TYPE_META = {
  cash: { label: 'Tiền mặt', icon: Money },
  bank: { label: 'Ngân hàng', icon: Bank },
  ewallet: { label: 'Ví điện tử', icon: DeviceMobile },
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
              className="px-4 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-[#14181F] text-sm font-semibold flex items-center gap-2 transition"
            >
              <ArrowsLeftRight className="w-4 h-4 text-blue-700" weight="duotone" />
              Chuyển tiền
            </button>
          )}
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#14181F] hover:bg-[#252B37] text-white text-sm font-semibold flex items-center gap-2 transition"
          >
            <Plus className="w-4 h-4" weight="bold" />
            Thêm ví
          </button>
        </div>
      </div>

      {/* Thẻ Tổng tài sản */}
      <div className="bg-[#14181F] text-white p-6 rounded-2xl">
        <p className="text-xs uppercase tracking-wide text-stone-400">Tổng tài sản ({wallets.length} ví)</p>
        <p className="text-3xl font-bold mt-1.5 tabular-nums tracking-tight">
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
            const accent = w.color || '#146C43'
            return (
              <div
                key={w.id}
                className="bg-white p-5 rounded-2xl border border-stone-200/80 flex flex-col justify-between hover:border-stone-300 transition"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${accent}1A`, color: accent }}
                    >
                      <Icon className="w-5 h-5" weight="duotone" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[#14181F]">{w.name}</h3>
                      <span className="text-xs text-stone-400">{meta.label}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(w)}
                      className="p-1.5 text-stone-400 hover:text-[#14181F] hover:bg-stone-100 rounded-lg"
                      title="Sửa ví"
                    >
                      <PencilSimple className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeletingWallet(w)}
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                      title="Xóa ví"
                    >
                      <Trash className="w-4 h-4" />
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