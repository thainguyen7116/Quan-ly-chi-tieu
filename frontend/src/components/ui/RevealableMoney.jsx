/**
 * ============================================================================
 * RevealableMoney.jsx — Hiển thị số tiền có nút con mắt Ẩn / Hiện (bảo mật)
 * ============================================================================
 * Hiện chỉ dùng tại thẻ lớn "Tổng tài sản hiện có" trên trang Tổng quan
 * (các mục còn lại hiển thị thẳng số tiền để người dùng đọc nhanh).
 * Hỗ trợ 2 chế độ:
 *  - Tự quản lý state (`localRevealed`) khi không truyền `controlledRevealed`.
 *  - Controlled từ component cha (`controlledRevealed` + `onToggleControlled`)
 *    khi nhiều dòng cần ẩn/hiện đồng bộ bằng 1 nút duy nhất.
 */

import { useState } from 'react'
import { formatVND } from '../../utils/format'

// Biểu tượng con mắt SVG: mắt mở khi `open = true` (đang hiện số tiền) và mắt gạch chéo khi đang ẩn
function EyeGlyph({ open, className = 'w-4 h-4' }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
        <circle cx="12" cy="12" r="2.8" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8" />
      <path d="M9.5 6.3A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.8 16.8 0 0 1-3.3 4.1" />
      <path d="M6.4 8.2A16.7 16.7 0 0 0 2.5 12s3.5 6 9.5 6a9.6 9.6 0 0 0 3.7-.7" />
    </svg>
  )
}

/**
 * Hiển thị số tiền mặc định ĐANG ẨN (•••••• đ).
 * Mỗi mục có con mắt riêng để người dùng bấm xem/ẩn độc lập.
 */
export default function RevealableMoney({
  amount,
  prefix = '',
  className = '',
  buttonClassName = '',
  iconSize = 'w-4 h-4',
  dark = false,
  controlledRevealed,
  onToggleControlled,
  hideButton = false,
}) {
  // State nội bộ dùng trong chế độ uncontrolled (mặc định đang ẩn `false`)
  const [localRevealed, setLocalRevealed] = useState(false)
  // Xác định chế độ controlled (cha truyền `controlledRevealed` tường minh) hay uncontrolled (tự quản lý)
  const isControlled = controlledRevealed !== undefined
  // Trạng thái ẩn/hiện thực tế được áp dụng để render
  const revealed = isControlled ? controlledRevealed : localRevealed

  // Đổi trạng thái ẩn/hiện khi bấm nút con mắt
  const handleToggle = (e) => {
    // Chặn hành vi mặc định & nổi bọt sự kiện để không kích hoạt onClick của thẻ cha (VD: card có link)
    e.preventDefault()
    e.stopPropagation()
    if (isControlled) {
      // Ở chế độ controlled: ủy quyền cho component cha xử lý bật/tắt đồng bộ
      onToggleControlled?.()
    } else {
      // Ở chế độ uncontrolled: tự đảo state cục bộ
      setLocalRevealed((v) => !v)
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5 max-w-full">
      {/* Chuỗi số tiền dùng `tabular-nums` để chữ số thẳng hàng; che thành "•••••• đ" khi đang ẩn */}
      <span className={`tabular-nums ${className}`}>
        {revealed ? `${prefix}${formatVND(amount)}` : '•••••• đ'}
      </span>

      {/* Nút con mắt ẩn/hiện (có thể tắt qua `hideButton` khi dùng nút chung bên ngoài) */}
      {!hideButton && (
        <button
          type="button"
          onClick={handleToggle}
          title={revealed ? 'Ẩn số tiền' : 'Hiện số tiền'}
          aria-label={revealed ? 'Ẩn số tiền' : 'Hiện số tiền'}
          className={`p-1 rounded-md transition shrink-0 ${
            dark
              ? 'text-white/80 hover:text-white hover:bg-white/15'
              : 'text-[#6B8279] dark:text-[#8CA49A] hover:text-[#236350] dark:hover:text-[#6EE7B7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B]'
          } ${buttonClassName}`}
        >
          <EyeGlyph open={revealed} className={iconSize} />
        </button>
      )}
    </span>
  )
}

export { EyeGlyph }
