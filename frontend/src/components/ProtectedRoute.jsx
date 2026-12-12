/**
 * ============================================================================
 * ProtectedRoute.jsx — Route Guard bảo vệ các trang yêu cầu đăng nhập
 * ============================================================================
 * Luồng hoạt động:
 *  1. Khi AuthContext đang xác thực token lưu trong localStorage (`loading === true`),
 *     hiển thị spinner toàn màn hình để tránh chớp màn hình redirect sang /login.
 *  2. Nếu không có `user` -> chuyển hướng về `/login` (replace để không quay lại bằng nút Back).
 *  3. Nếu đã đăng nhập -> render các route con thông qua `<Outlet />`.
 */

import { Navigate, Outlet } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute() {
  // ==================== CONTEXT XÁC THỰC ====================
  // Lấy thông tin người dùng hiện tại (`user`) và cờ đang kiểm tra phiên đăng nhập (`loading`)
  const { user, loading } = useAuth()

  // ==================== KIỂM TRA & GIAO DIỆN JSX ====================
  // Bước 1: Đang khôi phục phiên từ token trong localStorage -> hiển thị spinner chờ
  // giúp tránh hiện tượng chớp trang hoặc redirect nhầm về /login trước khi API /auth/me trả về
  if (loading) {
    return (
      /* Màn hình chờ căn giữa hỗ trợ cả giao diện Sáng / Tối */
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0D1412]">
        <Loader2 className="w-8 h-8 text-teal-600 dark:text-[#5CC9A7] animate-spin" />
      </div>
    )
  }

  // Bước 2: Đã kiểm tra xong nhưng chưa đăng nhập -> chuyển hướng về /login
  // Dùng `replace` để ghi đè lịch sử trình duyệt, tránh người dùng bấm Back quay lại trang bị chặn
  if (!user) {
    return <Navigate to="/login" replace />
  }

  // Bước 3: Người dùng hợp lệ -> cho phép hiển thị các route con bên trong (ví dụ AppLayout)
  return <Outlet />
}
