import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { walletService } from '../services/walletService'
import { formatVND } from '../utils/format'
import { CategoryIcon } from '../utils/categoryIcons'
import RevealableMoney from '../components/ui/RevealableMoney'
import WalletModal from '../components/WalletModal'
import TransferModal from '../components/TransferModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Skeleton from '../components/ui/Skeleton'

const TYPE_META = {
  cash: { label: 'Tiền mặt', icon: 'banknote' },
  bank: { label: 'Ngân hàng', icon: 'landmark' },
  ewallet: { label: 'Ví điện tử', icon: 'wallet' },
}

export default function Wallets() {
  const { refreshKey, triggerRefresh } = useOutletContext()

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
      {/* Header gọn + Nút thao tác */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Quản lý ví</h2>
        <div className="flex flex-wrap items-center gap-2">
          {wallets.length >= 2 && (
            <button
              onClick={() => setIsTransferOpen(true)}
              className="px-4 py-2 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#141E1B] hover:bg-[#EAF3F0] dark:hover:bg-[#1A2F28] text-[#236350] dark:text-[#6EE7B7] text-sm font-bold transition"
            >
              ⇄ Chuyển tiền
            </button>
          )}
          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold shadow-sm transition"
          >
            + Thêm ví mới
          </button>
        </div>
      </div>

      {/* Thẻ Tổng tài sản — dịu mắt, có con mắt ẩn mặc định */}
      <div className="ledger-card p-6 rounded-2xl bg-gradient-to-r from-[#EAF3F0] to-[#F4F9F7] dark:from-[#162923] dark:to-[#141E1B] border-[#CBE0D8] dark:border-[#253D35]">
        <p className="text-xs font-bold uppercase tracking-wider text-[#4C6B61] dark:text-[#89A89D]">
          Tổng tài sản hiện có ({wallets.length} ví)
        </p>
        <div className="mt-2">
          <RevealableMoney
            amount={totalBalance}
            className="text-3xl font-bold text-[#1F2E29] dark:text-[#E7F0EC] tracking-tight"
            iconSize="w-5 h-5"
          />
        </div>
      </div>

      {/* Danh sách thẻ ví chi tiết — hiển thị trực tiếp số dư từng ví */}
      {loading ? (
        <Skeleton rows={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {wallets.map((w) => {
            const meta = TYPE_META[w.type] || TYPE_META.cash
            const accent = w.color || '#2D7A63'
            return (
              <div
                key={w.id}
                className="ledger-card p-5 rounded-2xl flex flex-col justify-between hover:border-[#9DC6B7] dark:hover:border-[#396354] transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: `${accent}1A`,
                        borderColor: `${accent}40`,
                        color: accent,
                      }}
                    >
                      <CategoryIcon name={meta.icon} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-[#1F2E29] dark:text-[#E7F0EC] leading-snug break-words">{w.name}</h3>
                      <span className="text-xs text-[#6B8279] dark:text-[#93ABA1]">{meta.label}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleOpenEdit(w)}
                      className="px-2 py-1 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] rounded-lg"
                    >
                      Sửa
                    </button>
                    <button
                      onClick={() => setDeletingWallet(w)}
                      className="px-2 py-1 text-xs font-semibold text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                    >
                      Xóa
                    </button>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#ECF2EF] dark:border-[#1E2D28]">
                  <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mb-1">Số dư hiện tại</p>
                  <p
                    className={`text-xl font-bold tabular-nums ${
                      w.balance < 0 ? 'text-[#C93B3B] dark:text-[#F06A6A]' : 'text-[#1F2E29] dark:text-[#E7F0EC]'
                    }`}
                  >
                    {formatVND(w.balance)}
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
