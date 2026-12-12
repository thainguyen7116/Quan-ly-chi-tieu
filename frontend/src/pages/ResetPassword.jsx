/**
 * ============================================================================
 * ResetPassword.jsx — Chuyển hướng tương thích ngược cho đường dẫn `/reset-password`
 * ============================================================================
 * Luồng đặt lại mật khẩu nay đã gom trọn vào quy trình 3 bước OTP tại `/forgot-password`,
 * nên route cũ chỉ giữ lại để chuyển hướng an toàn, tránh lỗi 404 nếu người dùng mở bookmark cũ.
 */

import { Navigate } from 'react-router-dom'

// ============================================================================
// COMPONENT CHUYỂN HƯỚNG TƯƠNG THÍCH NGƯỢC
// ============================================================================

export default function ResetPassword() {
  // Dùng `replace` để thay thế bản ghi lịch sử trình duyệt, tránh kẹt nút Back khi quay lại
  return <Navigate to="/forgot-password" replace />
}
