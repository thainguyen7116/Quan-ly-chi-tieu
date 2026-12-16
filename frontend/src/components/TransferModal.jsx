/**
 * ============================================================================
 * TransferModal.jsx — Modal Chuyển tiền nội bộ giữa 2 ví
 * ============================================================================
 * Ý nghĩa nghiệp vụ:
 *  - Dùng khi rút tiền mặt từ Ngân hàng, nạp tiền vào Ví điện tử, chuyển giữa 2 tài khoản...
 *  - Gọi `walletService.transfer` -> backend trừ ví nguồn, cộng ví đích và ghi 1 bản ghi
 *    loại `transfer` (không bị tính vào tổng Thu nhập hay Chi tiêu của tháng).
 */

import { useEffect, useState, useRef } from 'react'
import toast from 'react-hot-toast'
import { Calendar, ArrowRight } from 'lucide-react'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { formatVND, getTodayISO } from '../utils/format'
import { walletService } from '../services/walletService'

// ==================== HÀM PHỤ ====================

// Chuyển chuỗi ngày chuẩn ISO (`YYYY-MM-DD`) sang định dạng hiển thị Việt Nam (`DD/MM/YYYY`)
const formatDisplayDate = (isoDate) => {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

export default function TransferModal({ isOpen, onClose, wallets, onSuccess }) {
  // ==================== STATE & REF ====================
  const [fromWalletId, setFromWalletId] = useState('') // ID ví nguồn (ví bị trừ tiền)
  const [toWalletId, setToWalletId] = useState('')     // ID ví đích (ví được cộng tiền)
  const [amount, setAmount] = useState('')             // Số tiền chuyển khoản nội bộ (VND)
  const [date, setDate] = useState(getTodayISO())      // Ngày thực hiện chuyển tiền (`YYYY-MM-DD`)
  const [note, setNote] = useState('')                 // Ghi chú chuyển tiền (vd: "Rút tiền mặt")
  const [submitting, setSubmitting] = useState(false)  // Khóa nút xác nhận trong lúc gọi API

  // Ref trỏ tới `<input type="date">` ẩn để mở lịch chọn ngày khi bấm vào khung hiển thị
  const dateInputRef = useRef(null)

  // ==================== EFFECT ====================
  // Kích hoạt khi mở modal và danh sách có từ 2 ví trở lên:
  // chọn sẵn ví đầu tiên làm ví nguồn, ví thứ hai làm ví đích và reset số tiền/ngày/ghi chú
  useEffect(() => {
    if (!isOpen || wallets.length < 2) return
    setFromWalletId(wallets[0].id)
    setToWalletId(wallets[1].id)
    setAmount('')
    setDate(getTodayISO())
    setNote('')
  }, [isOpen, wallets])

  // ==================== HÀM XỬ LÝ SỰ KIỆN ====================

  // Mở bộ chọn lịch trên desktop; trên iOS/Android input trong suốt phủ toàn ô sẽ tự mở lịch gốc khi chạm
  const handleDateInputClick = (e) => {
    try {
      e.currentTarget.showPicker?.()
    } catch {
      // iOS Safari tự mở lịch sẵn
    }
  }

  // Xử lý xác nhận chuyển tiền giữa 2 ví:
  // Bước 1: Kiểm tra ví nguồn và ví đích phải khác nhau.
  // Bước 2: Kiểm tra số tiền hợp lệ (> 0).
  // Bước 3: Gọi `walletService.transfer` để backend trừ ví nguồn, cộng ví đích và lưu bản ghi `transfer`.
  // Bước 4: Thông báo toast thành công, gọi `onSuccess()` cập nhật lại số dư ví và đóng modal.
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (Number(fromWalletId) === Number(toWalletId)) {
      return toast.error('Ví nguồn và ví đích phải khác nhau')
    }
    if (!amount || Number(amount) <= 0) {
      return toast.error('Vui lòng nhập số tiền lớn hơn 0')
    }

    setSubmitting(true)
    try {
      await walletService.transfer({
        from_wallet_id: Number(fromWalletId),
        to_wallet_id: Number(toWalletId),
        amount: Number(amount),
        transaction_date: date,
        note,
      })
      toast.success('Đã chuyển tiền giữa các ví')
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Chuyển tiền thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  // ==================== GIAO DIỆN JSX ====================
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Chuyển tiền giữa các ví">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Khối 1: Ô nhập số tiền chuyển (dùng tông màu trung tính/xanh của `type="income"`) */}
        <CurrencyInput value={amount} onChange={setAmount} type="income" />

        {/* Khối 2: Cụm chọn Ví nguồn -> mũi tên chỉ hướng -> Ví đích (hiển thị kèm số dư hiện có) */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          {/* Select chọn ví nguồn */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Từ ví</label>
            <select
              value={fromWalletId}
              onChange={(e) => setFromWalletId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatVND(w.balance)})
                </option>
              ))}
            </select>
          </div>

          {/* Biểu tượng mũi tên biểu thị dòng tiền chảy từ trái sang phải */}
          <div className="pb-2.5 text-slate-400 dark:text-[#8CA49A]">
            <ArrowRight className="w-4 h-4" />
          </div>

          {/* Select chọn ví đích */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Đến ví</label>
            <select
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatVND(w.balance)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Khối 3: Ngày chuyển & Ghi chú */}
        <div className="grid grid-cols-2 gap-3">
          {/* Ô chọn ngày hiển thị dạng `DD/MM/YYYY` kèm `<input type="date">` phủ toàn ô để chọn mượt trên mọi thiết bị */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Ngày chuyển</label>
            <div className="relative flex items-center justify-between w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] text-sm text-slate-800 dark:text-[#E7F0EC] bg-white dark:bg-[#101815] cursor-pointer hover:border-teal-600 focus-within:border-teal-600 tabular-nums">
              <span>{formatDisplayDate(date)}</span>
              <Calendar className="w-4 h-4 text-slate-400 dark:text-[#8CA49A] shrink-0" />
              <input
                ref={dateInputRef}
                type="date"
                aria-label="Chọn ngày chuyển tiền"
                value={date}
                onClick={handleDateInputClick}
                onChange={(e) => {
                  if (e.target.value) setDate(e.target.value)
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

          {/* Ô nhập ghi chú cho giao dịch chuyển nội bộ */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Ghi chú</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        {/* Nút xác nhận chuyển tiền (màu xanh dương để phân biệt với nút Thu/Chi màu xanh ngọc) */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang xử lý...' : 'Xác nhận chuyển tiền'}
        </button>
      </form>
    </Modal>
  )
}