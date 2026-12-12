/**
 * AXIOS HTTP CLIENT DÙNG CHUNG CHO TOÀN BỘ FRONTEND
 * ------------------------------------------------------------
 * - Tự đọc `VITE_API_URL` (mặc định `http://localhost:5000/api`).
 * - Request interceptor: tự động đính kèm `Authorization: Bearer <token>` từ localStorage.
 * - Response interceptor: nếu bất kỳ API nào trả 401 (hết hạn phiên / bị khóa / đổi mật khẩu
 *   từ máy khác) thì tự xóa token và đưa người dùng về trang `/login`.
 */
import axios from 'axios'

// Khởi tạo instance Axios dùng chung với địa chỉ gốc từ biến môi trường và định dạng JSON
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor: tự động lấy JWT từ localStorage và gắn vào header `Authorization`
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor: bắt lỗi 401 tập trung để tự đăng xuất khi phiên hết hạn hoặc bị thu hồi
api.interceptors.response.use(
  // Trả nguyên response khi request thành công (2xx)
  (response) => response,
  (error) => {
    const reqUrl = error.config?.url || ''
    // Bỏ qua các endpoint xác thực công khai vì lỗi 401 ở đây là sai mật khẩu/OTP, không phải hết phiên
    const isAuthRoute =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/forgot-password') ||
      reqUrl.includes('/auth/verify-otp') ||
      reqUrl.includes('/auth/reset-password')
    if (error.response?.status === 401 && !isAuthRoute) {
      // Xóa token hỏng/hết hạn và chuyển trình duyệt về trang đăng nhập (tránh vòng lặp reload nếu đã ở `/login`)
      localStorage.removeItem('token')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    // Chuyển tiếp lỗi về nơi gọi để hiển thị toast hoặc xử lý riêng
    return Promise.reject(error)
  }
)

export default api
