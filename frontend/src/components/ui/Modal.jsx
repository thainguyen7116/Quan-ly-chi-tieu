/**
 * ============================================================================
 * Modal.jsx — Component hộp thoại (dialog) nền tảng dùng chung toàn app
 * ============================================================================
 * Hành vi responsive & kỹ thuật:
 *  - Render qua React Portal (`createPortal(..., document.body)`) để không bao giờ
 *    bị kẹt/che khuất bởi `backdrop-filter`, `transform` hay `z-index` của header/sidebar.
 *  - Mobile: bám đáy màn hình dạng bottom-sheet (bo góc trên, tự chừa safe-area đáy).
 *  - Desktop (>= sm): căn giữa màn hình, chiều rộng tùy chỉnh qua `maxWidthClass`.
 *  - Hỗ trợ đóng nhanh khi bấm ra ngoài nền mờ hoặc nhấn phím Escape; khóa cuộn nền khi mở.
 */

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export default function Modal({ isOpen, onClose, title, children, maxWidthClass = 'sm:max-w-md' }) {
  // Khóa cuộn trang nền và lắng nghe phím Escape khi hộp thoại đang mở
  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  // Không render DOM khi hộp thoại đang đóng để giữ cây component gọn và reset state bên trong nếu cần
  if (!isOpen) return null

  return createPortal(
    // Lớp phủ nền mờ toàn màn hình (`z-50`), mobile neo xuống đáy (`items-end`), desktop căn giữa (`sm:items-center`)
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 dark:bg-black/70 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Khung hộp thoại giới hạn chiều cao tối đa 88dvh để phần thân luôn nằm gọn trong màn hình và cuộn độc lập */}
      <div className={`bg-white dark:bg-[#141E1B] w-full ${maxWidthClass} rounded-t-2xl sm:rounded-2xl border border-[#DCECE3] dark:border-[#253630] shadow-2xl max-h-[88dvh] flex flex-col`}>
        {/* Thanh tiêu đề modal gồm tên hộp thoại và nút đóng (X) */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECF4EF] dark:border-[#1E2D28] shrink-0">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1D2C27] hover:text-slate-600 dark:hover:text-[#E7F0EC] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Vùng nội dung chính của modal, tự sinh thanh cuộn dọc và chừa vùng an toàn đáy trên iPhone */}
        <div
          className="p-5 overflow-y-auto overscroll-contain"
          style={{ paddingBottom: 'max(20px, calc(env(safe-area-inset-bottom) + 12px))' }}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  )
}