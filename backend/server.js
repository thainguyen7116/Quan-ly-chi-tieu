/**
 * ĐIỂM KHỞI CHẠY BACKEND (Express Server)
 * ------------------------------------------------------------
 * Luồng xử lý mỗi HTTP request đi vào server theo thứ tự:
 * 1. helmet()       -> thêm HTTP security headers chống tấn công cơ bản
 * 2. cors()         -> chỉ cho phép các domain frontend trong CLIENT_URL gọi API
 * 3. express.json() -> parse JSON body (tối đa 1mb để nhận ảnh avatar base64)
 * 4. Rate Limiter   -> giới hạn tần suất gọi API chống spam / brute-force
 * 5. Route Handlers -> /api/auth, /api/wallets, /api/categories, /api/transactions,
 *                      /api/dashboard, /api/budgets, /api/admin
 * 6. errorHandler   -> bắt mọi lỗi phát sinh và trả JSON thống nhất về frontend
 */
// === 1. Nạp thư viện & kiểm tra biến môi trường bắt buộc ===
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
// Đọc toàn bộ biến cấu hình từ file backend/.env vào process.env
require('dotenv').config()

// Bắt buộc phải có JWT_SECRET để ký & xác thực token đăng nhập; thiếu thì dừng server ngay để tránh chạy thiếu bảo mật
if (!process.env.JWT_SECRET) {
  console.error('LỖI: Thiếu biến JWT_SECRET trong file .env')
  process.exit(1)
}

// Nạp hàm khởi tạo database (hỗ trợ cả SQLite cục bộ lẫn Turso Cloud)
const { initDb } = require('./db')

// === 2. Nạp các nhóm router API và middleware xử lý lỗi ===
const authRoutes = require('./routes/auth')
const walletRoutes = require('./routes/wallets')
const categoryRoutes = require('./routes/categories')
const transactionRoutes = require('./routes/transactions')
const dashboardRoutes = require('./routes/dashboard')
const budgetRoutes = require('./routes/budgets')
const adminRoutes = require('./routes/admin')
const feedbackRoutes = require('./routes/feedback')
const announcementRoutes = require('./routes/announcements')
const errorHandler = require('./middleware/errorHandler')

// Khởi tạo ứng dụng Express và lấy cổng lắng nghe (mặc định 5000 nếu .env không cấu hình PORT)
const app = express()
const PORT = process.env.PORT || 5000

// === 3. Cấu hình Proxy, CORS & middleware bảo mật toàn cục ===
// Tin tưởng 1 lớp Reverse Proxy phía trước (Render, Railway, Nginx) để lấy đúng IP client cho rate-limit
app.set('trust proxy', 1)

// Đọc danh sách domain Frontend được phép gọi API (phân tách bằng dấu phẩy trong biến CLIENT_URL)
// Tự động bỏ dấu "/" thừa ở cuối để tránh lỗi CORS nếu dán link từ thanh địa chỉ trình duyệt
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'https://quan-ly-chi-tieu-five-fawn.vercel.app',
]
const allowedOrigins = Array.from(
  new Set([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...(process.env.CLIENT_URL || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  ])
)

// Tự động gắn các HTTP security headers (XSS, Clickjacking, MIME sniffing...)
app.use(helmet())
// Kiểm soát truy cập chéo nguồn (CORS): chỉ chấp nhận các origin nằm trong allowedOrigins
app.use(
  cors({
    origin: (origin, callback) => {
      // Cho phép request không có origin (UptimeRobot, curl, mobile app) hoặc nằm trong whitelist
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      // Từ chối các trang web lạ không nằm trong danh sách cho phép
      callback(new Error('Không được phép truy cập bởi CORS'))
    },
    // Cho phép gửi kèm header Authorization / cookie khi frontend bật credentials
    credentials: true,
  })
)
// Parse body JSON cho mọi request, giới hạn tối đa 1mb để đủ chứa ảnh đại diện dạng base64 mà vẫn chống payload quá lớn
app.use(express.json({ limit: '1mb' }))

// === 4. Cấu hình giới hạn tần suất (Rate Limiting) ===
// Bộ giới hạn chặt cho nhóm /api/auth (tối đa 30 request / 15 phút / IP) nhằm chống brute-force mật khẩu & spam OTP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Thao tác quá nhiều lần, vui lòng thử lại sau 15 phút' },
})

// Bộ giới hạn chung cho toàn bộ các API nghiệp vụ còn lại (tối đa 300 request / 15 phút / IP)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu, vui lòng chậm lại một chút' },
})

// === 5. Đăng ký Endpoint kiểm tra sức khỏe & các nhóm Route API ===
// Health check cho UptimeRobot hoặc dịch vụ giám sát ping định kỳ (đặt trước apiLimiter để không bị giới hạn)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend Quan-ly-chi-tieu đang chạy!', time: new Date().toISOString() })
})

// Gắn nhóm API xác thực với authLimiter chặt hơn trước khi áp apiLimiter chung cho phần còn lại
app.use('/api/auth', authLimiter, authRoutes)
// Áp dụng giới hạn tần suất chung cho mọi endpoint bắt đầu bằng /api
app.use('/api', apiLimiter)
// Các nhóm API quản lý dữ liệu chi tiêu & quản trị hệ thống
app.use('/api/wallets', walletRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/transactions', transactionRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/budgets', budgetRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/feedback', feedbackRoutes)
app.use('/api/announcements', announcementRoutes)

// === 6. Middleware xử lý lỗi tập trung & khởi chạy máy chủ ===
// Luôn đặt sau cùng để hứng mọi lỗi truyền qua next(err) từ toàn bộ middleware và routes phía trên
app.use(errorHandler)

// Khởi tạo database xong mới mở cổng lắng nghe HTTP request từ client
initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server chạy tại cổng ${PORT}`)
    })
  })
  .catch((err) => {
    console.error('LỖI KHỞI TẠO DATABASE:', err)
    process.exit(1)
  })