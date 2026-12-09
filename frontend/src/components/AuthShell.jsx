import BrandMark from './ui/BrandMark'

const HIGHLIGHTS = [
  'Ghi nhanh khoản thu chi trong vài giây, tự động cập nhật số dư từng ví.',
  'Đặt hạn mức chi tiêu theo tháng và theo dõi dòng tiền 6 tháng rõ ràng.',
  'Xuất file Excel/CSV bất kỳ lúc nào, dữ liệu tách biệt cho riêng tài khoản của bạn.',
]

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-[#F6F6F3] flex">
      {/* Cột trái: Nhận diện thương hiệu (chỉ hiện trên Desktop) */}
      <aside className="hidden lg:flex lg:w-[44%] xl:w-[42%] bg-[#14181F] text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <BrandMark size={38} dark />
          <div>
            <p className="text-base font-bold tracking-tight text-white leading-tight">Sổ Chi Tiêu</p>
            <p className="text-xs text-stone-400">Tài chính cá nhân gọn gàng</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h2 className="text-3xl font-bold leading-snug tracking-tight text-white">
            Biết rõ tiền đang đi đâu, mỗi ngày một nhẹ đầu hơn.
          </h2>
          <ul className="space-y-3.5 text-sm text-stone-300">
            {HIGHLIGHTS.map((text, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-stone-500">
          © {new Date().getFullYear()} Sổ Chi Tiêu
        </p>
      </aside>

      {/* Cột phải: Form chính */}
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="flex items-center gap-2.5 mb-7 lg:hidden">
            <BrandMark size={34} />
            <span className="text-lg font-bold tracking-tight text-[#14181F]">Sổ Chi Tiêu</span>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_rgba(20,24,31,0.04)] p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-[#14181F]">{title}</h1>
              {subtitle && <p className="text-sm text-stone-500 mt-1">{subtitle}</p>}
            </div>

            {children}

            {footer && <div className="mt-6 pt-5 border-t border-stone-100">{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  )
}
