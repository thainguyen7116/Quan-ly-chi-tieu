/**
 * AXIOS HTTP CLIENT DÙNG CHUNG CHO TOÀN BỘ FRONTEND
 * ------------------------------------------------------------
 * - Tự đọc `VITE_API_URL` (mặc định `http://localhost:5000/api`).
 * - Request interceptor: tự động đính kèm `Authorization: Bearer <token>` từ localStorage.
 * - Bộ nhớ đệm GET ngắn hạn (25 giây) + gộp request trùng đang bay (in-flight deduplication):
 *   giúp chuyển qua lại giữa các tab Tổng quan / Sổ thu chi / Ví tiền / Ngân sách gần như tức thì.
 *   Mọi thao tác ghi (`POST`/`PUT`/`PATCH`/`DELETE`) hoặc đăng xuất đều tự xóa sạch cache để số liệu luôn chuẩn 100%.
 * - Response interceptor: nếu bất kỳ API nào trả 401 (hết hạn phiên / bị khóa / đổi mật khẩu
 *   từ máy khác) thì tự xóa token, cache và đưa người dùng về trang `/login`.
 */
import axios from 'axios'

// Khởi tạo instance Axios dùng chung với địa chỉ gốc từ biến môi trường và định dạng JSON
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' },
})

// ==================== BỘ NHỚ ĐỆM GET NGẮN HẠN & GỘP REQUEST TRÙNG ====================
const GET_CACHE_TTL_MS = 25_000
const getCache = new Map()
const inFlightGets = new Map()

export function clearApiCache() {
  getCache.clear()
  inFlightGets.clear()
}

function buildCacheKey(url, config) {
  const token = localStorage.getItem('token') || ''
  const tokenSuffix = token ? token.slice(-12) : 'anon'
  const paramsStr = config?.params ? JSON.stringify(config.params) : ''
  return `${tokenSuffix}::${url}::${paramsStr}`
}

const rawGet = api.get.bind(api)

api.get = (url, config = {}) => {
  // Không cache endpoint kiểm tra phiên `/auth/me` hoặc khi caller chủ động yêu cầu `skipCache`
  if (config?.skipCache || String(url).includes('/auth/me')) {
    return rawGet(url, config)
  }

  const key = buildCacheKey(url, config)
  const cached = getCache.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.response)
  }

  // Nếu đang có 1 request GET giống hệt chưa trả về -> dùng chung Promise để không gọi trùng
  const inflight = inFlightGets.get(key)
  if (inflight) {
    return inflight
  }

  const promise = rawGet(url, config)
    .then((response) => {
      if (getCache.size > 120) getCache.clear()
      getCache.set(key, { response, expiresAt: Date.now() + GET_CACHE_TTL_MS })
      return response
    })
    .finally(() => {
      inFlightGets.delete(key)
    })

  inFlightGets.set(key, promise)
  return promise
}

// Request interceptor: tự động lấy JWT từ localStorage và gắn vào header `Authorization`
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor: xóa cache khi có thao tác ghi & bắt lỗi 401 tập trung
api.interceptors.response.use(
  (response) => {
    const method = String(response.config?.method || 'get').toLowerCase()
    // Bất kỳ thao tác thay đổi dữ liệu nào thành công -> xóa sạch cache GET để lần đọc tiếp theo luôn mới nhất
    if (method !== 'get' && method !== 'head' && method !== 'options') {
      clearApiCache()
    }
    return response
  },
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
      // Xóa token hỏng/hết hạn, cache user và cache API rồi chuyển trình duyệt về trang đăng nhập
      clearApiCache()
      localStorage.removeItem('token')
      localStorage.removeItem('user_cache')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export default api
