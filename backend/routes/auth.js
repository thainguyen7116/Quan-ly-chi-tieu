const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()

const registerSchema = z.object({
  full_name: z
    .string({ message: 'Vui lòng nhập họ tên' })
    .trim()
    .min(2, 'Họ tên phải từ 2 đến 60 ký tự')
    .max(60, 'Họ tên phải từ 2 đến 60 ký tự'),
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
  password: z
    .string({ message: 'Vui lòng nhập mật khẩu' })
    .min(6, 'Mật khẩu phải có ít nhất 6 ký tự')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
})

const loginSchema = z.object({
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
  password: z.string({ message: 'Vui lòng nhập mật khẩu' }).min(1, 'Vui lòng nhập mật khẩu'),
})

const changePasswordSchema = z.object({
  current_password: z
    .string({ message: 'Vui lòng nhập mật khẩu hiện tại' })
    .min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  new_password: z
    .string({ message: 'Vui lòng nhập mật khẩu mới' })
    .min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự')
    .max(128, 'Mật khẩu mới tối đa 128 ký tự'),
})

const profileSchema = z.object({
  full_name: z
    .string({ message: 'Vui lòng nhập họ tên' })
    .trim()
    .min(2, 'Họ tên phải từ 2 đến 60 ký tự')
    .max(60, 'Họ tên phải từ 2 đến 60 ký tự'),
})

function signAuthToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, tv: user.token_version ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )
}

// 1. Đăng ký tài khoản + tự động tạo 2 ví mặc định trong 1 transaction
router.post('/register', validate(registerSchema), (req, res, next) => {
  const { full_name: fullName, email, password } = req.body
  const passwordHash = bcrypt.hashSync(password, 10)

  try {
    const userId = runTransaction(() => {
      const userRes = db
        .prepare('INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)')
        .run(fullName, email, passwordHash)

      const newUserId = Number(userRes.lastInsertRowid)

      const insertWallet = db.prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, 0, ?, ?)'
      )
      insertWallet.run(newUserId, 'Tiền mặt', 'cash', 'banknote', '#16A34A')
      insertWallet.run(newUserId, 'Ngân hàng', 'bank', 'landmark', '#2563EB')

      return newUserId
    })

    const token = signAuthToken({ id: userId, email, token_version: 0 })

    res.status(201).json({
      success: true,
      token,
      user: { id: userId, full_name: fullName, email, currency: 'VND' },
    })
  } catch (err) {
    if (err.errcode === 2067 || err.message?.includes('UNIQUE')) {
      return res.status(400).json({ success: false, message: 'Email này đã được đăng ký' })
    }
    next(err)
  }
})

// 2. Đăng nhập
router.post('/login', validate(loginSchema), (req, res) => {
  const { email, password } = req.body

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' })
  }

  const token = signAuthToken(user)

  res.json({
    success: true,
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      currency: user.currency,
    },
  })
})

// 3. Lấy thông tin người dùng hiện tại (Frontend gọi khi F5 tải lại trang)
router.get('/me', authMiddleware, (req, res) => {
  const user = db
    .prepare('SELECT id, full_name, email, currency, created_at FROM users WHERE id = ?')
    .get(req.user.id)

  if (!user) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
  }
  res.json({ success: true, user })
})

// 4. Đổi mật khẩu (tăng token_version để vô hiệu hóa phiên cũ trên thiết bị khác)
router.put('/password', authMiddleware, validate(changePasswordSchema), (req, res, next) => {
  try {
    const { current_password, new_password } = req.body

    if (current_password === new_password) {
      return res
        .status(400)
        .json({ success: false, message: 'Mật khẩu mới không được trùng mật khẩu hiện tại' })
    }

    const user = db
      .prepare('SELECT id, email, password_hash, token_version FROM users WHERE id = ?')
      .get(req.user.id)

    if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
      return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không chính xác' })
    }

    const newHash = bcrypt.hashSync(new_password, 10)
    const nextVersion = (user.token_version ?? 0) + 1

    db.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').run(
      newHash,
      nextVersion,
      req.user.id
    )

    const token = signAuthToken({ id: user.id, email: user.email, token_version: nextVersion })

    res.json({ success: true, message: 'Đổi mật khẩu thành công', token })
  } catch (err) {
    next(err)
  }
})

// 5. PUT /api/auth/profile - Cập nhật họ tên hiển thị
router.put('/profile', authMiddleware, validate(profileSchema), (req, res, next) => {
  try {
    const { full_name: fullName } = req.body

    db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName, req.user.id)
    const user = db
      .prepare('SELECT id, full_name, email, currency, created_at FROM users WHERE id = ?')
      .get(req.user.id)

    res.json({ success: true, data: user })
  } catch (err) {
    next(err)
  }
})

module.exports = router