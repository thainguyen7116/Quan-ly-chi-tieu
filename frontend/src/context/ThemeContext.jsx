/**
 * CONTEXT GIAO DIỆN SÁNG / TỐI (ThemeContext)
 * ------------------------------------------------------------
 * Luồng đồng bộ Light Mode / Dark Mode:
 * 1. Trước khi React mount, script nhỏ trong `index.html` đã đọc `localStorage.theme`
 *    và gắn class `.dark` lên `<html>` để tránh bị chớp sáng lúc tải trang.
 * 2. Khi user đã đăng nhập, ưu tiên `user.theme` từ backend; ngược lại dùng `localStorage`.
 * 3. Khi user bấm chuyển chế độ ở Settings (`setThemeMode`): áp class `.dark` tức thì
 *    và gọi nền `PUT /api/auth/preferences` để lưu theo tài khoản.
 */
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import { authService } from '../services/authService'

// Khởi tạo Context quản lý giao diện Sáng/Tối và khóa lưu trong localStorage
const ThemeContext = createContext(null)
const STORAGE_KEY = 'theme'

// Đọc chế độ giao diện khởi tạo từ localStorage (mặc định là 'light' nếu chưa có hoặc đang chạy ngoài trình duyệt)
function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

// Gắn hoặc gỡ class `.dark` trực tiếp trên thẻ `<html>` để Tailwind kích hoạt toàn bộ style Dark Mode
function applyThemeClass(theme) {
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

export function ThemeProvider({ children }) {
  // Lấy thông tin user và hàm cập nhật từ AuthContext để đồng bộ tùy chọn theme theo tài khoản
  const { user, updateUser } = useAuth()
  // Trạng thái theme cục bộ dùng khi chưa đăng nhập hoặc trước khi có dữ liệu user
  const [localTheme, setLocalTheme] = useState(getInitialTheme)

  // Xác định theme hiệu lực: ưu tiên cấu hình `user.theme` từ DB nếu hợp lệ, ngược lại dùng `localTheme`
  const theme =
    user?.theme === 'dark' || user?.theme === 'light' ? user.theme : localTheme

  // Mỗi khi `theme` đổi (do đăng nhập, đồng bộ DB hay người dùng bấm chuyển), cập nhật thẻ `<html>` và localStorage
  useEffect(() => {
    applyThemeClass(theme)
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  // Chuyển sang chế độ cụ thể ('light' | 'dark'): phản hồi UI tức thì rồi lưu nền lên DB nếu đã đăng nhập
  const setThemeMode = useCallback(
    async (nextTheme) => {
      // Chuẩn hóa giá trị đầu vào để chỉ chấp nhận 'dark' hoặc 'light'
      const normalized = nextTheme === 'dark' ? 'dark' : 'light'
      // Cập nhật cục bộ + DOM + localStorage ngay lập tức (optimistic update)
      setLocalTheme(normalized)
      applyThemeClass(normalized)
      localStorage.setItem(STORAGE_KEY, normalized)

      if (user) {
        // Cập nhật trước trong AuthContext để tránh UI giật ngược về giá trị cũ
        updateUser({ theme: normalized })
        try {
          // Gửi API lưu tùy chọn vào cơ sở dữ liệu theo tài khoản
          const res = await authService.updatePreferences({ theme: normalized })
          updateUser(res.data.data)
        } catch {
          // Vẫn giữ chế độ đã chọn cục bộ nếu gọi API nền thất bại
        }
      }
    },
    [user, updateUser]
  )

  // Đảo ngược qua lại giữa Sáng và Tối
  const toggleTheme = useCallback(() => {
    setThemeMode(theme === 'dark' ? 'light' : 'dark')
  }, [theme, setThemeMode])

  return (
    // Cung cấp tên theme, cờ boolean `isDark` và 2 hàm chuyển đổi cho toàn bộ ứng dụng
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        setThemeMode,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

// Custom hook rút gọn để các component con đọc/chuyển đổi giao diện
export const useTheme = () => useContext(ThemeContext)
