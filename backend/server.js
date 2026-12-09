const budgetRoutes = require('./routes/budgets')
const dashboardRoutes = require('./routes/dashboard')
const walletRoutes = require('./routes/wallets')
const categoryRoutes = require('./routes/categories')
const transactionRoutes = require('./routes/transactions')
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
require('dotenv').config()

if (!process.env.JWT_SECRET) {
  console.error('LỖI: Thiếu biến JWT_SECRET trong file .env')
  process.exit(1)
}

require('./db') // Khởi tạo 5 bảng và seed danh mục mặc định

const authRoutes = require('./routes/auth')
const errorHandler = require('./middleware/errorHandler')

const app = express()
const PORT = process.env.PORT || 5000

// Middleware bảo mật & đọc JSON
app.use(helmet())
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
)
app.use(express.json())

// Giới hạn số lần gọi API đăng nhập/đăng ký để chống spam
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 30,
  message: { success: false, message: 'Thao tác quá nhiều lần, vui lòng thử lại sau 15 phút' },
})

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend Quan-ly-chi-tieu đang chạy!' })
})

app.use('/api/auth', authLimiter, authRoutes)
// Lưu ý: Các route wallets, categories, transactions, budgets sẽ gắn thêm vào đây ở Nhiệm vụ 2

// Middleware xử lý lỗi tập trung (luôn đặt dưới cùng, trước app.listen)
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`Server chạy tại http://localhost:${PORT}`)
})

app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/wallets', walletRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/transactions', transactionRoutes)

app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/wallets', walletRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/transactions', transactionRoutes)
app.use('/api/dashboard', dashboardRoutes)

app.use('/api/budgets', budgetRoutes)