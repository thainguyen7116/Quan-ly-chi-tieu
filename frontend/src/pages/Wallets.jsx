/**
 * ============================================================================
 * Wallets.jsx — Trang Quản lý Ví & Nguồn tiền (Route `/wallets`)
 * ============================================================================
 * Luồng hoạt động:
 *  - Hiển thị tổng tài sản (tổng số dư tất cả ví) và thẻ chi tiết từng ví
 *    (Tiền mặt, Ngân hàng, Ví điện tử).
 *  - Nút "Chuyển tiền" chỉ hiện khi có từ 2 ví trở lên, mở `TransferModal`
 *    để chuyển tiền nội bộ giữa các ví mà không làm sai lệch báo cáo Thu/Chi.
 *  - Mọi thao tác Thêm / Sửa / Xóa / Chuyển tiền đều gọi `triggerRefresh()`
 *    để cập nhật đồng bộ cả trang Ví lẫn trang Tổng quan.
 */

import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { walletService } from '../services/walletService'
import { formatVND } from '../utils/format'
import { CategoryIcon } from '../utils/categoryIcons'
import WalletModal from '../components/WalletModal'
import TransferModal from '../components/TransferModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Skeleton from '../components/ui/Skeleton'

// ============================================================================
// HẰNG SỐ METADATA LOẠI VÍ
// ============================================================================

// Ánh xạ mã loại ví từ backend sang nhãn tiếng Việt và tên icon hiển thị
const TYPE_META = {
  cash: { label: 'Tiền mặt', icon: 'banknote' },
  bank: { label: 'Ngân hàng', icon: 'landmark' },
  ewallet: { label: 'Ví điện tử', icon: 'wallet' },
}

export default function Wallets() {
  // ==========================================================================
  // CONTEXT & STATE QUẢN LÝ VÍ / MODAL
  // ==========================================================================

  // Lấy refreshKey và hàm triggerRefresh từ AppLayout để đồng bộ số dư toàn ứng dụng
  const { refreshKey, triggerRefresh } = useOutletContext()

  // Danh sách ví, tổng số dư hiện có và cờ đang tải
  const [wallets, setWallets] = useState([])
  const [totalBalance, setTotalBalance] = useState(0)
  const [loading, setLoading] = useState(true)

  // State điều khiển Modal thêm/sửa ví và Modal chuyển tiền giữa các ví
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false)
  const [editingWallet, setEditingWallet] = useState(null)
  const [isTransferOpen, setIsTransferOpen] = useState(false)

  // State điều khiển hộp thoại xác nhận xóa ví
  const [deletingWallet, setDeletingWallet] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // ==========================================================================
  // HÀM & EFFECT TẢI DỮ LIỆU VÍ
  // ==========================================================================

  // Gọi API lấy toàn bộ danh sách ví kèm tổng số dư tính sẵn từ backend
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

  // Tự động tải lại mỗi khi có biến động dữ liệu toàn cục (refreshKey thay đổi)
  useEffect(() => {
    loadWallets()
  }, [refreshKey])

  // ==========================================================================
  // HÀM XỬ LÝ SỰ KIỆN
  // ==========================================================================

  // Mở modal tạo ví mới (xóa dữ liệu ví đang sửa)
  const handleOpenAdd = () => {
    setEditingWallet(null)
    setIsWalletModalOpen(true)
  }

  // Mở modal chỉnh sửa với thông tin ví được chọn
  const handleOpenEdit = (wallet) => {
    setEditingWallet(wallet)
    setIsWalletModalOpen(true)
  }

  // Xác nhận xóa ví đang chọn (backend sẽ từ chối nếu ví đã có giao dịch phát sinh)
  const handleConfirmDelete = async () => {
    if (!deletingWallet) return
    setDeleting(true)
    try {
      await walletService.remove(deletingWallet.id)
      toast.success('Đã xóa ví thành công')
      setDeletingWallet(null)
      // Kích hoạt đồng bộ lại cả trang Ví và trang Tổng quan
      triggerRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa ví')
    } finally {
      setDeleting(false)
    }
  }

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <div className="space-y-6">
      {/* Header gọn + Nút thao tác (Chuyển tiền & Thêm ví mới) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Quản lý ví</h2>
        <div className="flex flex-wrap items-center gap-2">
          {/* Nút chuyển tiền nội bộ chỉ hiển thị khi người dùng có từ 2 ví trở lên */}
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

      {/* Thẻ Tổng tài sản: tự chuyển sang màu đỏ nếu tổng số dư bị âm */}
      <div className="ledger-card p-6 rounded-2xl bg-gradient-to-r from-[#EAF3F0] to-[#F4F9F7] dark:from-[#162923] dark:to-[#141E1B] border-[#CBE0D8] dark:border-[#253D35]">
        <p className="text-xs font-bold uppercase tracking-wider text-[#4C6B61] dark:text-[#89A89D]">
          Tổng tài sản hiện có ({wallets.length} ví)
        </p>
        <p
          className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${
            totalBalance < 0 ? 'text-[#C93B3B] dark:text-[#F06A6A]' : 'text-[#1F2E29] dark:text-[#E7F0EC]'
          }`}
        >
          {formatVND(totalBalance)}
        </p>
      </div>

      {/* Danh sách thẻ ví chi tiết — hiển thị trực tiếp số dư từng ví */}
      {loading ? (
        <Skeleton rows={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {wallets.map((w) => {
            // Lấy metadata icon/nhãn theo loại ví và màu nhấn riêng của ví
            const meta = TYPE_META[w.type] || TYPE_META.cash
            const accent = w.color || '#2D7A63'
            return (
              <div
                key={w.id}
                className="ledger-card p-5 rounded-2xl flex flex-col justify-between hover:border-[#9DC6B7] dark:hover:border-[#396354] transition"
              >
                {/* Phần đầu thẻ: icon loại ví + tên ví + nút Sửa/Xóa */}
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

                {/* Phần cuối thẻ: hiển thị số dư hiện tại của ví */}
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

      {/* Modal tạo mới hoặc chỉnh sửa thông tin ví */}
      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        editingWallet={editingWallet}
        onSuccess={triggerRefresh}
      />

      {/* Modal chuyển tiền nội bộ giữa 2 ví */}
      <TransferModal
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        wallets={wallets}
        onSuccess={triggerRefresh}
      />

      {/* Hộp thoại xác nhận trước khi xóa ví */}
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
