/**
 * ============================================================================
 * BrandMark.jsx — Logo vector của ứng dụng "Sổ Chi Tiêu"
 * ============================================================================
 * Props:
 *  - `size`: kích thước cạnh vuông (px), mặc định 36
 *  - `inverted`: nếu `true` (đặt trên nền xanh đậm như AuthShell) thì đổi sang nền trắng/nét xanh
 */

export default function BrandMark({ size = 36, inverted = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      {/* Nền bo góc ngoài của biểu trưng: đảo màu trắng khi đặt trên nền xanh đậm (`inverted`) */}
      <rect width="40" height="40" rx="11" fill={inverted ? '#FFFFFF' : '#2D7A63'} />
      {/* Khung hình vuông mô phỏng bìa quyển sổ chi tiêu */}
      <rect
        x="11"
        y="11"
        width="18"
        height="18"
        rx="4"
        stroke={inverted ? '#2D7A63' : '#FFFFFF'}
        strokeWidth="1.9"
      />
      {/* Hai đường gạch ngang tượng trưng cho các dòng ghi chép thu chi trong sổ */}
      <path
        d="M15.5 17H24.5M15.5 22H20.5"
        stroke={inverted ? '#2D7A63' : '#FFFFFF'}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      {/* Chấm tròn điểm nhấn màu xanh ngọc ở góc phải dòng dưới */}
      <circle cx="24" cy="22" r="1.5" fill={inverted ? '#3C8E75' : '#CBE7DC'} />
    </svg>
  )
}
