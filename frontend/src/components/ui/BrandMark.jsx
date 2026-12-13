/**
 * ============================================================================
 * BrandMark.jsx — Logo thương hiệu "Sổ Chi Tiêu" (Biểu tượng ví tiền tối giản)
 * ============================================================================
 * Thiết kế theo phong cách ứng dụng tài chính hiện đại:
 *  - Khung squircle chuyển sắc xanh ngọc sâu (`#31876C` -> `#154D3D`),
 *    nổi bật rõ ràng trên cả nền sáng, nền tối và màn hình chính điện thoại.
 *  - Hình khối ví có tờ tiền/thẻ nghiêng và khóa bấm tối giản, đọc rõ từ 24px tới 512px.
 *  - Dùng `useId()` cho mã gradient để nhiều logo trên cùng 1 trang không xung đột ID.
 */

import { useId } from 'react'

export default function BrandMark({ size = 36, inverted = false }) {
  const gradId = useId()

  // Đảo bảng màu khi đặt trên nền xanh đậm (banner trang Đăng nhập / Đăng ký)
  const bgFill = inverted ? '#FFFFFF' : `url(#${gradId})`
  const cardFill = inverted ? '#7AC4AA' : '#98E2C6'
  const bodyFill = inverted ? '#1F6A53' : '#FFFFFF'
  const claspFill = inverted ? '#7AC4AA' : '#98E2C6'
  const dotFill = inverted ? '#FFFFFF' : '#144B3B'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      {!inverted && (
        <defs>
          <linearGradient id={gradId} x1="6" y1="2" x2="42" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#31876C" />
            <stop offset="100%" stopColor="#154D3D" />
          </linearGradient>
        </defs>
      )}

      {/* Nền squircle bo tròn mềm */}
      <rect width="48" height="48" rx="13" fill={bgFill} />

      {/* Thẻ / tờ tiền xếp nghiêng phía sau thân ví */}
      <path d="M15.6 17.5L29.1 12.1C30.9 11.4 32.9 12.4 33.4 14.3L34.3 17.5H15.6Z" fill={cardFill} />

      {/* Thân ví bo góc khuyết rãnh gắn khóa */}
      <path
        d="M11.5 20.5C11.5 18.6 13.0 17.1 14.9 17.1H33.3C35.0 17.1 36.3 18.4 36.3 20.1V23.2H29.6C26.9 23.2 24.7 25.4 24.7 28.1C24.7 30.8 26.9 33.0 29.6 33.0H36.3V33.6C36.3 35.3 35.0 36.6 33.3 36.6H14.9C13.0 36.6 11.5 35.1 11.5 33.2V20.5Z"
        fill={bodyFill}
      />

      {/* Quai khóa ví và nút bấm tròn */}
      <rect x="26.7" y="25.2" width="10.8" height="5.8" rx="2.9" fill={claspFill} />
      <circle cx="29.7" cy="28.1" r="1.55" fill={dotFill} />
    </svg>
  )
}
