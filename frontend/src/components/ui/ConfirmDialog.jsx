/**
 * ============================================================================
 * ConfirmDialog.jsx — Hộp thoại xác nhận thao tác nguy hiểm (xóa dữ liệu)
 * ============================================================================
 * Bọc `Modal` cơ sở với 2 nút "Hủy" và "Xóa ngay" (khóa nút khi đang `loading`).
 */

import Modal from './Modal'

export default function ConfirmDialog({ isOpen, onClose, onConfirm, title, message, loading }) {
  return (
    // Tái sử dụng Modal nền tảng với tiêu đề mặc định "Xác nhận"
    <Modal isOpen={isOpen} onClose={onClose} title={title || 'Xác nhận'}>
      {/* Nội dung cảnh báo mô tả hậu quả của hành động trước khi thực hiện */}
      <p className="text-slate-600 dark:text-[#A5BBB2] text-sm mb-6">{message}</p>

      {/* Hàng nút hành động: khóa cả 2 nút khi đang gọi API (`loading = true`) để tránh bấm lặp */}
      <div className="flex gap-3 justify-end">
        {/* Nút hủy bỏ, đóng hộp thoại mà không thay đổi dữ liệu */}
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-[#CBE0D8] bg-slate-100 dark:bg-[#1D2C27] hover:bg-slate-200 dark:hover:bg-[#263832]"
        >
          Hủy
        </button>

        {/* Nút xác nhận màu đỏ nhấn mạnh thao tác xóa/nguy hiểm */}
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className="px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"
        >
          {loading ? 'Đang xử lý...' : 'Xóa ngay'}
        </button>
      </div>
    </Modal>
  )
}