/**
 * ============================================================================
 * Skeleton.jsx — Hiệu ứng khung giữ chỗ (loading placeholder) khi đang tải API
 * ============================================================================
 * Truyền `rows` để điều chỉnh số dòng giả lập.
 */

export default function Skeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {/* Lặp tạo `rows` thẻ giữ chỗ có hiệu ứng nhấp nháy (`animate-pulse`) */}
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="bg-white dark:bg-[#141E1B] p-4 rounded-2xl border border-slate-200 dark:border-[#253630] animate-pulse flex items-center gap-3">
          {/* Hình tròn mô phỏng icon/avatar bên trái */}
          <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-[#22322C] shrink-0" />
          {/* Hai thanh ngang mô phỏng dòng tiêu đề và dòng mô tả phụ ở giữa */}
          <div className="flex-1 space-y-2">
            <div className="h-4 bg-slate-200 dark:bg-[#22322C] rounded w-1/3" />
            <div className="h-3 bg-slate-100 dark:bg-[#1B2823] rounded w-1/2" />
          </div>
          {/* Thanh ngắn bên phải mô phỏng cột số tiền */}
          <div className="h-4 bg-slate-200 dark:bg-[#22322C] rounded w-20" />
        </div>
      ))}
    </div>
  )
}