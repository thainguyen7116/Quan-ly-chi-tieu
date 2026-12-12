/**
 * ============================================================================
 * WalletModal.jsx — Modal Tạo mới / Chỉnh sửa Ví tiền (Tiền mặt, Ngân hàng, Ví điện tử)
 * ============================================================================
 * Luồng hoạt động:
 *  - Nhận `editingWallet` để tự chuyển giữa chế độ tạo mới và chỉnh sửa.
 *  - Ô số dư tự động định dạng dấu chấm hàng nghìn (vi-VN) nhưng state luôn giữ số nguyên.
 *  - Sau khi gọi `walletService.create/update`, kích hoạt `onSuccess()` để trang Ví
 *    và Dashboard cập nhật lại tổng tài sản.
 */

import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import Modal from './ui/Modal'
import { walletService } from '../services/walletService'

// ==================== HẰNG SỐ CẤU HÌNH ====================

// Danh sách 3 loại nguồn tiền được hệ thống hỗ trợ
const WALLET_TYPES = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'bank', label: 'Ngân hàng' },
  { value: 'ewallet', label: 'Ví điện tử' },
]

// Bảng 6 màu nhận diện để phân biệt trực quan giữa các thẻ ví
const WALLET_COLORS = ['#0D9488', '#2563EB', '#7C3AED', '#EA580C', '#16A34A', '#475569']

export default function WalletModal({ isOpen, onClose, editingWallet, onSuccess }) {
  // ==================== STATE ====================
  const [name, setName] = useState('')                // Tên hiển thị của ví (vd: "Vietcombank", "Ví tiền mặt")
  const [type, setType] = useState('bank')            // Loại nguồn tiền: 'cash' | 'bank' | 'ewallet'
  const [balance, setBalance] = useState('')          // Số dư lưu dưới dạng số nguyên (hoặc '' khi trống)
  const [color, setColor] = useState('#0D9488')       // Mã màu hex trang trí cho thẻ ví
  const [submitting, setSubmitting] = useState(false) // Khóa nút submit trong lúc chờ API tạo/cập nhật ví

  // ==================== EFFECT ====================
  // Kích hoạt khi mở modal hoặc đổi ví cần sửa:
  // nạp thông tin ví cũ vào form nếu `editingWallet` tồn tại, ngược lại reset về giá trị mặc định
  useEffect(() => {
    if (!isOpen) return
    if (editingWallet) {
      setName(editingWallet.name)
      setType(editingWallet.type)
      setBalance(editingWallet.balance)
      setColor(editingWallet.color || '#0D9488')
    } else {
      setName('')
      setType('bank')
      setBalance('')
      setColor('#0D9488')
    }
  }, [isOpen, editingWallet])

  // ==================== TÍNH TOÁN DẪN XUẤT ====================
  // Định dạng số dư theo chuẩn dấu chấm hàng nghìn Việt Nam (`1.000.000`) chỉ để hiển thị trên input
  const formattedBalance =
    balance !== '' ? new Intl.NumberFormat('vi-VN').format(Number(balance)) : ''

  // ==================== HÀM XỬ LÝ SỰ KIỆN ====================

  // Xử lý khi người dùng nhập vào ô số dư:
  // loại bỏ mọi ký tự không phải chữ số (`/\D/g`) rồi lưu số nguyên vào state `balance`
  const handleBalanceChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '')
    setBalance(raw ? Number(raw) : '')
  }

  // Gửi biểu mẫu tạo mới hoặc cập nhật ví:
  // Bước 1: Kiểm tra tên ví không được bỏ trống.
  // Bước 2: Chuẩn hóa payload (trim tên, nếu để trống số dư thì mặc định là 0).
  // Bước 3: Gọi `walletService.update` (nếu đang sửa) hoặc `walletService.create` (nếu tạo mới).
  // Bước 4: Thông báo toast, gọi `onSuccess()` đồng bộ lại danh sách ví & tổng tài sản, rồi đóng modal.
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      return toast.error('Vui lòng nhập tên ví')
    }

    setSubmitting(true)
    try {
      const payload = {
        name: name.trim(),
        type,
        balance: balance === '' ? 0 : Number(balance),
        color,
      }

      if (editingWallet) {
        await walletService.update(editingWallet.id, payload)
        toast.success('Đã cập nhật ví')
      } else {
        await walletService.create(payload)
        toast.success('Đã tạo ví mới')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  // ==================== GIAO DIỆN JSX ====================
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editingWallet ? 'Sửa thông tin ví' : 'Thêm ví mới'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Khối 1: Ô nhập tên ví (tự động focus khi mở modal) */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Tên ví</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
            autoFocus
          />
        </div>

        {/* Khối 2: Bộ nút chọn loại nguồn tiền (Tiền mặt / Ngân hàng / Ví điện tử) */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Loại nguồn tiền</label>
          <div className="grid grid-cols-3 gap-2">
            {WALLET_TYPES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setType(item.value)}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                  type === item.value
                    ? 'border-teal-600 dark:border-[#5CC9A7] bg-teal-50 dark:bg-[#183028] text-teal-700 dark:text-[#6EE7B7]'
                    : 'border-slate-200 dark:border-[#253630] text-slate-600 dark:text-[#B4C8C0] hover:bg-slate-50 dark:hover:bg-[#1B2823]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Khối 3: Ô nhập số dư (hiển thị dấu chấm ngăn cách hàng nghìn + ký hiệu đơn vị `đ` bên phải) */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
            {editingWallet ? 'Số dư hiện tại' : 'Số dư ban đầu'}
          </label>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              value={formattedBalance}
              onChange={handleBalanceChange}
              placeholder="0"
              className="w-full px-3 py-2.5 pr-8 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm font-semibold text-slate-800 dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600 tabular-nums"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-[#7E968C]">đ</span>
          </div>
        </div>

        {/* Khối 4: Dải nút tròn chọn màu nhận diện cho thẻ ví */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">Màu nhận diện</label>
          <div className="flex gap-3">
            {WALLET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-8 h-8 rounded-full transition ${
                  color === c ? 'ring-2 ring-offset-2 ring-slate-800 dark:ring-white dark:ring-offset-[#141E1B] scale-110' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        {/* Nút xác nhận tạo hoặc lưu thay đổi ví */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition disabled:opacity-50 mt-2"
        >
          {submitting ? 'Đang lưu...' : editingWallet ? 'Lưu thay đổi' : 'Tạo ví'}
        </button>
      </form>
    </Modal>
  )
}