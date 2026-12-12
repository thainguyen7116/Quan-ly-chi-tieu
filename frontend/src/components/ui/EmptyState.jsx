/**
 * ============================================================================
 * EmptyState.jsx — Thẻ hiển thị trạng thái trống (chưa có dữ liệu)
 * ============================================================================
 * Dùng khi danh sách giao dịch, ví, ngân sách hoặc kết quả tìm kiếm rỗng.
 * Có thể truyền thêm `actionLabel` + `onAction` để hiển thị nút hành động tạo mới.
 */

export default function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-white dark:bg-[#141E1B] rounded-2xl border border-slate-200 dark:border-[#253630]">
      {/* Vòng tròn icon minh họa (chỉ hiển thị khi component cha truyền prop `icon`) */}
      {Icon && (
        <div className="w-14 h-14 rounded-full bg-teal-50 dark:bg-[#183028] text-teal-600 dark:text-[#5CC9A7] flex items-center justify-center mb-4">
          <Icon className="w-7 h-7" />
        </div>
      )}

      {/* Tiêu đề chính và đoạn mô tả phụ (tùy chọn) giải thích trạng thái trống */}
      <h3 className="text-base font-semibold text-slate-800 dark:text-[#E7F0EC]">{title}</h3>
      {description && <p className="text-sm text-slate-500 dark:text-[#93ABA1] mt-1 max-w-xs">{description}</p>}

      {/* Nút kêu gọi hành động (CTA) như "Thêm giao dịch", chỉ hiện khi có đủ nhãn & callback */}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}