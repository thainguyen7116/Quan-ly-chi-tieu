const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
require('dotenv').config()

if (!process.env.JWT_SECRET) {
  console.error('LỖI: Thiếu biến JWT_SECRET trong file .env')
  process.exit(1)
}

require('./db')

const authRoutes = require('./routes/auth')
const walletRoutes = require('./routes/wallets')
const categoryRoutes = require('./routes/categories')
const transactionRoutes = require('./routes/transactions')
const dashboardRoutes = require('./routes/dashboard')
const budgetRoutes = require('./routes/budgets')
const errorHandler = require('./middleware/errorHandler')

const app = express()
const PORT = process.env.PORT || 5000

// Bắt buộc khi deploy sau Reverse Proxy (Render, Railway, Nginx)
app.set('trust proxy', 1)

// Cho phép 1 hoặc nhiều domain Frontend (phân tách bằng dấu phẩy trong .env)
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

app.use(helmet())
app.use(
  cors({
    origin: (origin, callback) => {
      // Cho phép request không có origin (UptimeRobot, curl, mobile app) hoặc nằm trong whitelist
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true)
      }
      callback(new Error('Không được phép truy cập bởi CORS'))
    },
    credentials: true,
  })
)
app.use(express.json({ limit: '100kb' }))

// Giới hạn chống spam đăng nhập/đăng ký
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Thao tác quá nhiều lần, vui lòng thử lại sau 15 phút' },
})

// Giới hạn chung cho toàn bộ API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Quá nhiều yêu cầu, vui lòng chậm lại một chút' },
})

// Health check cho UptimeRobot ping chống ngủ server
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend Quan-ly-chi-tieu đang chạy!', time: new Date().toISOString() })
})

app.use('/api/auth', authLimiter, authRoutes)
app.use('/api', apiLimiter)
app.use('/api/wallets', walletRoutes)
app.use('/api/categories', categoryRoutes)
app.use('/api/transactions', transactionRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/budgets', budgetRoutes)

app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`Server chạy tại cổng ${PORT}`)
})