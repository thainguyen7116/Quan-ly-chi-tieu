/**
 * CONTEXT XÁC THỰC NGƯỜI DÙNG (AuthContext)
 * ------------------------------------------------------------
 * Giữ trạng thái đăng nhập toàn cục cho toàn bộ ứng dụng:
 * - Khi mở app (`useEffect`): nếu `localStorage` có `token`, tự gọi `GET /api/auth/me`
 *   để lấy thông tin user mới nhất (họ tên, avatar, theme, role...).
 * - Cung cấp các hàm: `login`, `register`, `completeRegister`, `logout`, `updateUser`.
 * - Mọi component con chỉ cần gọi `useAuth()` để đọc `user` hoặc cập nhật sau khi đổi profile/avatar.
 */
import { createContext, useContext, useState, useEffect } from 'react'
import { authService } from '../services/authService'

// Khởi tạo React Context chứa thông tin xác thực dùng chung toàn ứng dụng
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  // Thông tin người dùng hiện tại (`null` nếu chưa đăng nhập)
  const [user, setUser] = useState(null)
  // Cờ báo đang kiểm tra phiên đăng nhập ban đầu để ProtectedRoute chờ trước khi redirect
  const [loading, setLoading] = useState(true)

  // Khôi phục phiên đăng nhập từ localStorage mỗi khi tải lại trang (F5)
  useEffect(() => {
    const initAuth = async () => {
      // Đọc JWT đã lưu; nếu không có token thì kết thúc kiểm tra ngay
      const token = localStorage.getItem('token')
      if (!token) {
        setLoading(false)
        return
      }
      try {
        // Gọi API xác thực token và lấy dữ liệu user mới nhất từ server
        const res = await authService.getMe()
        setUser(res.data.user)
      } catch {
        // Token hết hạn, bị thu hồi hoặc không hợp lệ -> xóa sạch để buộc đăng nhập lại
        localStorage.removeItem('token')
        setUser(null)
      } finally {
        // Dù thành công hay lỗi đều tắt trạng thái loading khởi tạo
        setLoading(false)
      }
    }
    initAuth()
  }, [])

  // Đăng nhập bằng email/mật khẩu: lưu JWT vào localStorage và cập nhật state `user`
  const login = async (email, password) => {
    const res = await authService.login({ email, password })
    localStorage.setItem('token', res.data.token)
    setUser(res.data.user)
    return res.data
  }

  // Đăng ký trực tiếp (luồng 1 bước): lưu token và đăng nhập ngay cho người dùng mới
  const register = async (full_name, email, password) => {
    const res = await authService.register({ full_name, email, password })
    localStorage.setItem('token', res.data.token)
    setUser(res.data.user)
    return res.data
  }

  // Hoàn tất bước cuối của luồng đăng ký xác thực OTP 3 bước (đặt mật khẩu bằng register_token)
  const completeRegister = async (register_token, password) => {
    const res = await authService.completeRegister({ register_token, password })
    localStorage.setItem('token', res.data.token)
    setUser(res.data.user)
    return res.data
  }

  // Đăng xuất: xóa token khỏi trình duyệt và đặt `user` về null
  const logout = () => {
    localStorage.removeItem('token')
    setUser(null)
  }

  // Gộp (merge) các trường vừa thay đổi (họ tên, avatar, theme...) vào state `user` hiện có
  const updateUser = (nextUser) => {
    setUser((prev) => (prev ? { ...prev, ...nextUser } : nextUser))
  }

  return (
    // Phân phối state và các hành động xác thực xuống toàn bộ cây component con
    <AuthContext.Provider
      value={{ user, loading, login, register, completeRegister, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// Custom hook rút gọn để các component con truy cập AuthContext
export const useAuth = () => useContext(AuthContext)
