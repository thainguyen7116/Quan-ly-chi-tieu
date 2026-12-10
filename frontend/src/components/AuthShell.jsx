import { CheckCircle2 } from 'lucide-react'
import BrandMark from './ui/BrandMark'

const HIGHLIGHTS = [
  'Ghi chép thu chi nhanh gọn',
  'Quản lý nhiều ví & nguồn tiền',
  'Theo dõi hạn mức ngân sách tháng',
]

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0D1412] flex flex-col lg:flex-row">
      {/* Banner xanh ngọc dịu mắt, mềm mại */}
      <aside
        className="relative overflow-hidden text-white lg:w-[46%] xl:w-[45%] px-6 py-8 sm:px-10 lg:px-12 lg:py-12 flex flex-col justify-between"
        style={{
          background:
            'radial-gradient(circle at 86% 16%, rgba(255, 255, 255, 0.16), transparent 44%), radial-gradient(circle at 12% 88%, rgba(203, 231, 220, 0.2), transparent 48%), linear-gradient(148deg, #256452 0%, #2F7A64 55%, #3E8E76 100%)',
        }}
      >
        {/* Đường cong sáng mềm trang trí */}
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

        {/* Logo đầu banner */}
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark size={40} inverted />
          <div>
            <p className="text-lg font-bold tracking-wide text-white leading-tight">Sổ Chi Tiêu</p>
            <p className="text-xs text-emerald-100 tracking-wider uppercase">
              Quản lý tài chính cá nhân
            </p>
          </div>
        </div>

        {/* Nội dung giới thiệu gọn gàng trên Desktop */}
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

        <div className="hidden lg:block" aria-hidden="true" />
      </aside>

      {/* Form sáng bên phải */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-8 lg:py-12">
        <div className="w-full max-w-[440px]">
          <div className="bg-white dark:bg-[#141E1B] rounded-2xl border border-[#DCECE3] dark:border-[#253630] shadow-[0_10px_28px_rgba(16,147,90,0.08)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] p-6 sm:p-8">
            <div className="mb-6 pb-4 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
              <h1 className="text-2xl sm:text-[26px] font-bold text-[#182920] dark:text-[#E7F0EC]">{title}</h1>
              {subtitle && <p className="text-sm text-[#5A7063] dark:text-[#93ABA1] mt-1">{subtitle}</p>}
            </div>

            {children}

            {footer && <div className="mt-6 pt-5 border-t border-[#ECF4EF] dark:border-[#1E2D28]">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  )
}
