/**
 * ============================================================================
 * categoryIcons.jsx — Bộ icon vector (SVG) & huy hiệu màu cho Danh mục / Ví
 * ============================================================================
 * Cách dùng:
 *  - Backend lưu tên icon dạng chuỗi (VD: 'utensils', 'car', 'wallet', ...).
 *  - `<CategoryIcon name="..." />` tra bảng GLYPHS; nếu không khớp thì fallback về 'tag'.
 *  - `<CategoryBadge icon color size isTransfer />` bọc icon trong ô vuông có nền & viền
 *    pha độ trong suốt theo mã màu hex của danh mục (dùng ở Sổ giao dịch, Ngân sách, Danh mục).
 */

// Bảng ánh xạ tên icon -> đường vẽ SVG nét mảnh phong cách sổ sách tài chính
// Gồm 3 nhóm chính: Chi tiêu sinh hoạt, Thu nhập/công việc, và Ví/Chuyển khoản/Mặc định
const GLYPHS = {
  // --- Nhóm Chi tiêu: ăn uống, di chuyển, nhà cửa, mua sắm, cà phê, giải trí, sức khỏe, học tập, quà tặng, khác ---
  utensils: (
    <>
      <path d="M6.5 4v6.5a2.5 2.5 0 0 0 5 0V4" />
      <path d="M9 4v16" />
      <path d="M16.5 4v16" />
      <path d="M16.5 4c2.2 0 3.5 2.1 3.5 5s-1.3 4.2-3.5 4.2" />
    </>
  ),
  car: (
    <>
      <path d="M4 13.5 6.2 8h11.6l2.2 5.5" />
      <rect x="3.5" y="13.5" width="17" height="4.5" rx="1.5" />
      <circle cx="7.5" cy="18.5" r="1.5" />
      <circle cx="16.5" cy="18.5" r="1.5" />
    </>
  ),
  home: (
    <>
      <path d="M3.5 11.2 12 4.5l8.5 6.7" />
      <path d="M6 10v9.5h12V10" />
      <path d="M10 19.5v-5h4v5" />
    </>
  ),
  'shopping-bag': (
    <>
      <path d="M6 8.5h12l1 11H5l1-11Z" />
      <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
    </>
  ),
  coffee: (
    <>
      <path d="M5 9.5h10.5v5.2a4.3 4.3 0 0 1-4.3 4.3H9.3A4.3 4.3 0 0 1 5 14.7V9.5Z" />
      <path d="M15.5 11h2a2 2 0 0 1 0 4h-2" />
      <path d="M8 6.5c0-1 .8-1.5.8-2.3M11.5 6.5c0-1 .8-1.5.8-2.3" />
    </>
  ),
  'gamepad-2': (
    <>
      <rect x="3.5" y="8" width="17" height="9" rx="4.5" />
      <path d="M8.5 10.5v4M6.5 12.5h4" />
      <circle cx="15.5" cy="11.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="17.3" cy="13.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  'heart-pulse': (
    <>
      <path d="M12 19.5s-7-4.4-7-9.6A4.1 4.1 0 0 1 9 5.8c1.3 0 2.4.7 3 1.8.6-1.1 1.7-1.8 3-1.8a4.1 4.1 0 0 1 4 4.1c0 5.2-7 9.6-7 9.6Z" />
      <path d="M8 12h2l1.2-2.2L13 14l1-2h2" />
    </>
  ),
  'book-open': (
    <>
      <path d="M12 6.5C10.2 5.2 7.5 4.8 4.5 5.5v13c3-.6 5.7-.2 7.5 1" />
      <path d="M12 6.5c1.8-1.3 4.5-1.7 7.5-1v13c-3-.6-5.7-.2-7.5 1" />
      <path d="M12 6.5v13" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="9.5" width="16" height="3.5" rx="0.8" />
      <path d="M5.5 13v6.5h13V13M12 9.5v10" />
      <path d="M12 9.5H9a2 2 0 1 1 2-2c.6.6 1 2 1 2Zm0 0h3a2 2 0 1 0-2-2c-.6.6-1 2-1 2Z" />
    </>
  ),
  'more-horizontal': (
    <>
      <circle cx="6.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  // --- Nhóm Thu nhập: tiền mặt/lương, thưởng, công việc, bạn bè/gia đình, nguồn thu khác ---
  banknote: (
    <>
      <rect x="3.5" y="6.5" width="17" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5h.5M17 14.5h.5" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9.5" r="4.5" />
      <path d="M9.5 13.5 8 20l4-2 4 2-1.5-6.5" />
    </>
  ),
  briefcase: (
    <>
      <rect x="4" y="8" width="16" height="11.5" rx="2" />
      <path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2M4 13h16" />
    </>
  ),
  users: (
    <>
      <circle cx="9.5" cy="9" r="3" />
      <path d="M4 19c.6-3 2.7-4.5 5.5-4.5S14.4 16 15 19" />
      <circle cx="16.5" cy="10" r="2.2" />
      <path d="M16.5 14.5c1.8.2 3.1 1.4 3.5 3.5" />
    </>
  ),
  'plus-circle': (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  // --- Nhóm Ví, Ngân hàng, Chuyển tiền nội bộ & Biểu tượng mặc định (tag) ---
  wallet: (
    <>
      <rect x="4" y="6.5" width="16" height="12.5" rx="2" />
      <path d="M14.5 11.5H20v3.5h-5.5a1.75 1.75 0 0 1 0-3.5Z" />
    </>
  ),
  landmark: (
    <>
      <path d="M4 9.5 12 4.5l8 5H4Z" />
      <path d="M6.5 9.5v8M10 9.5v8M14 9.5v8M17.5 9.5v8M4 18.5h16" />
    </>
  ),
  transfer: (
    <>
      <path d="M5 9h13m0 0-3.2-3.2M18 9l-3.2 3.2" />
      <path d="M19 15H6m0 0 3.2-3.2M6 15l3.2 3.2" />
    </>
  ),
  tag: (
    <>
      <path d="M4.5 11.2V5.5h5.7l8.3 8.3-5.7 5.7-8.3-8.3Z" />
      <circle cx="8.5" cy="9.2" r="1" fill="currentColor" stroke="none" />
    </>
  ),
}

// Component render SVG icon dựa theo tên (`name`); tự fallback về icon `tag` nếu tên không tồn tại
export function CategoryIcon({ name, className = 'w-5 h-5' }) {
  const glyph = GLYPHS[name] || GLYPHS.tag
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {glyph}
    </svg>
  )
}

// Bảng quy đổi kích thước huy hiệu (`sm` | `md` | `lg`) sang cặp class cho khung ngoài và icon bên trong
const SIZE_MAP = {
  sm: { box: 'w-8 h-8 rounded-lg', icon: 'w-4 h-4' },
  md: { box: 'w-9 h-9 rounded-lg', icon: 'w-[18px] h-[18px]' },
  lg: { box: 'w-10 h-10 rounded-xl', icon: 'w-5 h-5' },
}

// Huy hiệu danh mục kiểu cổ điển có viền mảnh + nền ngà pha tông theo màu hex của danh mục
export function CategoryBadge({ icon, color = '#13263B', size = 'md', isTransfer = false }) {
  // Chọn bộ kích thước theo `size` (mặc định `md` nếu truyền giá trị lạ)
  const dims = SIZE_MAP[size] || SIZE_MAP.md
  // Giao dịch chuyển ví luôn dùng tông xanh dương cố định `#1D4ED8`; các danh mục khác dùng màu riêng
  const tone = isTransfer ? '#1D4ED8' : color || '#13263B'

  return (
    <div
      className={`${dims.box} flex items-center justify-center shrink-0 border`}
      style={{
        // Thêm hậu tố alpha hex: `14` (~8% mờ) cho nền và `38` (~22% mờ) cho viền
        backgroundColor: `${tone}14`,
        borderColor: `${tone}38`,
        color: tone,
      }}
    >
      {/* Hiển thị icon mũi tên chuyển khoản khi `isTransfer = true`, ngược lại dùng icon của danh mục */}
      <CategoryIcon name={isTransfer ? 'transfer' : icon} className={dims.icon} />
    </div>
  )
}
