/**
 * ============================================================================
 * AuthShell.jsx — Khung bố cục chia 2 cột dùng chung cho các trang xác thực
 * ============================================================================
 * Dùng chung bởi: Login, Register, ForgotPassword, ResetPassword.
 *  - Cột trái: Banner thương hiệu màu xanh ngọc kèm 3 điểm nổi bật chính.
 *  - Cột phải: Thẻ form trắng/tối ở giữa, nhận `title`, `subtitle`, `children`
 *    (nội dung form) và `footer` (liên kết chuyển giữa Đăng nhập / Đăng ký).
 */

import { CheckCircle2 } from 'lucide-react'
import BrandMark from './ui/BrandMark'

// ==================== HẰNG SỐ CẤU HÌNH ====================
// Danh sách 3 lợi ích cốt lõi hiển thị ở cột giới thiệu bên trái (chỉ hiện trên màn hình Desktop)
const HIGHLIGHTS = [
  'Ghi chép thu chi nhanh gọn',
  'Quản lý nhiều ví & nguồn tiền',
  'Theo dõi hạn mức ngân sách tháng',
]

// Props:
// - `title`: Tiêu đề chính của form (vd: "Đăng nhập", "Tạo tài khoản")
// - `subtitle`: Mô tả phụ ngắn bên dưới tiêu đề (tùy chọn)
// - `children`: Nội dung các ô nhập liệu và nút submit của từng trang xác thực
// - `footer`: Khu vực liên kết phụ ở chân thẻ form (vd: chuyển sang Đăng ký / Quên mật khẩu)
export default function AuthShell({ title, subtitle, children, footer }) {
  // ==================== GIAO DIỆN JSX ====================
  return (
    /* Khung tổng toàn màn hình: xếp dọc trên Mobile, chia 2 cột ngang trên Desktop (lg:flex-row) */
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0D1412] flex flex-col lg:flex-row">
      {/* ==================== CỘT TRÁI: BANNER THƯƠNG HIỆU ==================== */}
      {/* Banner xanh ngọc dịu mắt, sử dụng nhiều lớp radial-gradient + linear-gradient tạo chiều sâu */}
      <aside
        className="relative overflow-hidden text-white lg:w-[46%] xl:w-[45%] px-6 py-8 sm:px-10 lg:px-12 lg:py-12 flex flex-col justify-between"
        style={{
          background:
            'radial-gradient(circle at 86% 16%, rgba(255, 255, 255, 0.16), transparent 44%), radial-gradient(circle at 12% 88%, rgba(203, 231, 220, 0.2), transparent 48%), linear-gradient(148deg, #256452 0%, #2F7A64 55%, #3E8E76 100%)',
        }}
      >
        {/* Họa tiết SVG đường cong & vòng tròn nét đứt trang trí nền góc dưới-phải (không bắt sự kiện chuột) */}
        <svg
          viewBox="0 0 600 600"
          fill="none"
          className="pointer-events-none absolute -right-24 -bottom-24 w-[460px] h-[460px] opacity-25"
          aria-hidden="true"
        >
          <path
            d="M40 430C120 310 230 370 330 245C430 120 490 170 570 60"
            stroke="#FFFFFF"
            strokeWidth="2.2"
          />
          <path
            d="M10 490C115 360 235 425 350 295C465 165 510 225 595 110"
            stroke="#D1FAE5"
            strokeWidth="1.4"
          />
          <circle cx="330" cy="245" r="95" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="5 6" />
        </svg>

        {/* Khối Logo & tên ứng dụng ở đầu banner (hiển thị trên cả Mobile và Desktop) */}
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark size={40} inverted />
          <div>
            <p className="text-lg font-bold tracking-wide text-white leading-tight">Sổ Chi Tiêu</p>
            <p className="text-xs text-emerald-100 tracking-wider uppercase">
              Quản lý tài chính cá nhân
            </p>
          </div>
        </div>

        {/* Khối thông điệp giới thiệu & danh sách điểm nổi bật (ẩn trên Mobile để form hiện lên ngay) */}
        <div className="relative z-10 hidden lg:block my-auto py-8 space-y-6 max-w-sm">
          <div className="space-y-2.5">
            <h2 className="text-3xl xl:text-4xl font-bold leading-[1.2] text-white">
              Kiểm soát chi tiêu
              <br />
              đơn giản mỗi ngày.
            </h2>
            <p className="text-sm leading-relaxed text-emerald-50/90">
              Theo dõi dòng tiền, ví cá nhân và ngân sách tháng tại một nơi duy nhất.
            </p>
          </div>

          {/* Danh sách 3 lợi ích cốt lõi từ mảng HIGHLIGHTS */}
          <ul className="space-y-3 pt-2">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-center gap-3 text-sm font-medium text-white/95"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Phần tử rỗng giúp `justify-between` cân đối vị trí khối giới thiệu ở giữa trên Desktop */}
        <div className="hidden lg:block" aria-hidden="true" />
      </aside>

      {/* ==================== CỘT PHẢI: THẺ FORM XÁC THỰC ==================== */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-8 lg:py-12">
        <div className="w-full max-w-[440px]">
          <div className="bg-white dark:bg-[#141E1B] rounded-2xl border border-[#DCECE3] dark:border-[#253630] shadow-[0_10px_28px_rgba(16,147,90,0.08)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] p-6 sm:p-8">
            {/* Tiêu đề & mô tả phụ của trang xác thực */}
            <div className="mb-6 pb-4 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
              <h1 className="text-2xl sm:text-[26px] font-bold text-[#182920] dark:text-[#E7F0EC]">{title}</h1>
              {subtitle && <p className="text-sm text-[#5A7063] dark:text-[#93ABA1] mt-1">{subtitle}</p>}
            </div>

            {/* Nội dung form được truyền vào từ trang con (Login / Register / Forgot / Reset) */}
            {children}

            {/* Chân thẻ form (chỉ hiển thị khi trang con có truyền prop `footer`) */}
            {footer && <div className="mt-6 pt-5 border-t border-[#ECF4EF] dark:border-[#1E2D28]">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  )
}
