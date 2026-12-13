/**
 * CONTEXT XÁC THỰC NGƯỜI DÙNG (AuthContext)
 * ------------------------------------------------------------
 * Giữ trạng thái đăng nhập toàn cục cho toàn bộ ứng dụng:
 * - Tối ưu mở app tức thì: đọc nhanh bản snapshot `user_cache` trong localStorage (nếu có kèm token)
 *   để hiển thị giao diện ngay lập tức, đồng thời gọi ngầm `GET /api/auth/me` xác thực & đồng bộ mới nhất.
 * - Cung cấp các hàm: `login`, `register`, `completeRegister`, `logout`, `updateUser`.
 * - Mọi component con chỉ cần gọi `useAuth()` để đọc `user` hoặc cập nhật sau khi đổi profile/avatar.
 */
import { createContext, useContext, useState, useEffect } from 'react'
import { authService } from '../services/authService'
import { clearApiCache } from '../services/api'

const USER_CACHE_KEY = 'user_cache'

function readCachedUser() {
  try {
    const token = localStorage.getItem('token')
    if (!token) return null
    const raw = localStorage.getItem(USER_CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeCachedUser(userObj) {
  try {
    if (userObj) {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(userObj))
    } else {
      localStorage.removeItem(USER_CACHE_KEY)
    }
  } catch {
    // Bỏ qua nếu bộ nhớ localStorage bị đầy (vd: avatar lớn trên chế độ ẩn danh)
  }
}

// Khởi tạo React Context chứa thông tin xác thực dùng chung toàn ứng dụng
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const initialCached = readCachedUser()
  // Thông tin người dùng hiện tại: nạp sẵn từ cache nếu đã đăng nhập trước đó để tránh màn hình chờ trắng
  const [user, setUser] = useState(initialCached)
  // Chỉ hiện màn hình chờ khởi tạo khi có token nhưng chưa có snapshot cache
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token') && !initialCached))

  // Xác thực lại phiên đăng nhập từ server mỗi khi mở app (chạy ngầm nếu đã có cache)
  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('token')
      if (!token) {
        writeCachedUser(null)
        setLoading(false)
        return
      }
      try {
        const res = await authService.getMe()
        setUser(res.data.user)
        writeCachedUser(res.data.user)
      } catch {
        clearApiCache()
        localStorage.removeItem('token')
        writeCachedUser(null)
        setUser(null)
      } finally {
        setLoading(false)
      }
    }
    initAuth()
  }, [])

  // Đăng nhập bằng email/mật khẩu: xóa cache cũ, lưu JWT & snapshot user
  const login = async (email, password) => {
    clearApiCache()
    const res = await authService.login({ email, password })
    localStorage.setItem('token', res.data.token)
    writeCachedUser(res.data.user)
    setUser(res.data.user)
    return res.data
  }

  // Đăng ký trực tiếp (luồng 1 bước): lưu token và đăng nhập ngay cho người dùng mới
  const register = async (full_name, email, password) => {
    clearApiCache()
    const res = await authService.register({ full_name, email, password })
    localStorage.setItem('token', res.data.token)
    writeCachedUser(res.data.user)
    setUser(res.data.user)
    return res.data
  }

  // Hoàn tất bước cuối của luồng đăng ký xác thực OTP 3 bước (đặt mật khẩu bằng register_token)
  const completeRegister = async (register_token, password) => {
    clearApiCache()
    const res = await authService.completeRegister({ register_token, password })
    localStorage.setItem('token', res.data.token)
    writeCachedUser(res.data.user)
    setUser(res.data.user)
    return res.data
  }

  // Đăng xuất: xóa token, cache API và snapshot user
  const logout = () => {
    clearApiCache()
    localStorage.removeItem('token')
    writeCachedUser(null)
    setUser(null)
  }

  // Gộp (merge) các trường vừa thay đổi (họ tên, avatar, theme...) vào state `user` và đồng bộ cache
  const updateUser = (nextUser) => {
    setUser((prev) => {
      const merged = prev ? { ...prev, ...nextUser } : nextUser
      writeCachedUser(merged)
      return merged
    })
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, completeRegister, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// Custom hook rút gọn để các component con truy cập AuthContext
export const useAuth = () => useContext(AuthContext)
