/**
 * ============================================================================
 * AdminRoute.jsx — Route Guard bảo vệ khu vực Quản trị (/admin)
 * ============================================================================
 * Đặt bên trong ProtectedRoute nên `user` đã được xác thực sẵn.
 * Nếu tài khoản không có `role === 'admin'`, tự động đẩy về trang Tổng quan (`/`).
 * (Lưu ý: đây chỉ là lớp bảo vệ UI; mọi API `/api/admin/*` đều được backend
 * kiểm tra lại bằng middleware `requireAdmin.js`).
 */

import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AdminRoute() {
  // ==================== CONTEXT XÁC THỰC ====================
  // Lấy thông tin tài khoản hiện tại từ AuthContext (đã qua bước kiểm tra của ProtectedRoute)
  const { user } = useAuth()

  // ==================== KIỂM TRA QUYỀN & GIAO DIỆN JSX ====================
  // Chặn người dùng chưa đăng nhập hoặc không có vai trò 'admin'
  // Chuyển hướng về trang Tổng quan ('/') với `replace` để không lưu đường dẫn /admin vào lịch sử
  if (!user || user.role !== 'admin') {
    return <Navigate to="/" replace />
  }

  // Tài khoản đúng quyền admin -> render các route quản trị con
  return <Outlet />
}
