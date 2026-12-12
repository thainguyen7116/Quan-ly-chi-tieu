/**
 * ============================================================================
 * UserAvatar.jsx — Ảnh đại diện người dùng có fallback về chữ cái viết tắt
 * ============================================================================
 * Cách hoạt động:
 *  - Ưu tiên dùng `src` truyền trực tiếp (nếu có), sau đó đến `user?.avatar` (base64 JPEG).
 *  - Nếu ảnh lỗi (`onError`) thì ghi nhớ `failedSrc` và tự động rơi về chữ viết tắt
 *    của họ + tên (VD: "Nguyễn Thái Nguyên" -> "NN") thay vì hiện ảnh vỡ.
 */

import { useState } from 'react'

// Tách chữ cái đại diện từ họ tên người dùng để hiển thị khi không có ảnh hoặc ảnh bị lỗi
function getInitials(name = '') {
  // Cắt chuỗi theo khoảng trắng và loại bỏ phần tử rỗng
  const parts = name.trim().split(/\s+/).filter(Boolean)
  // Không có tên -> dùng chữ mặc định "U" (User)
  if (parts.length === 0) return 'U'
  // Chỉ có 1 từ -> lấy 2 ký tự đầu in hoa
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  // Từ 2 từ trở lên -> ghép chữ cái đầu của từ đầu tiên (họ) và từ cuối cùng (tên)
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

// Bảng quy đổi kích thước avatar (`sm` | `md` | `lg` | `xl`) sang chiều rộng, chiều cao và cỡ chữ
const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-9 h-9 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
}

export default function UserAvatar({ user, src, size = 'md', className = '' }) {
  // Ưu tiên prop `src` truyền trực tiếp (kể cả chuỗi rỗng/null khi đang preview xóa ảnh), nếu không có mới lấy `user?.avatar`
  const avatarSrc = src !== undefined ? src : user?.avatar
  // Lưu URL/base64 gần nhất bị tải lỗi để không hiển thị ảnh vỡ; nếu `avatarSrc` đổi sang nguồn mới thì tự thử lại
  const [failedSrc, setFailedSrc] = useState(null)
  const hasValidImage = Boolean(avatarSrc) && failedSrc !== avatarSrc

  // Lấy lớp CSS kích thước theo `size`, mặc định `md`
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-[#EAF3F0] dark:bg-[#193029] border border-[#CBE0D8] dark:border-[#2C4A40] text-[#236350] dark:text-[#6EE7B7] font-bold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {/* Hiển thị ảnh đại diện nếu nguồn hợp lệ; nếu ảnh lỗi (`onError`) thì ghi nhận `failedSrc` và fallback về chữ cái đầu */}
      {hasValidImage ? (
        <img
          src={avatarSrc}
          alt={user?.full_name || 'Ảnh đại diện'}
          onError={() => setFailedSrc(avatarSrc)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{getInitials(user?.full_name)}</span>
      )}
    </div>
  )
}
