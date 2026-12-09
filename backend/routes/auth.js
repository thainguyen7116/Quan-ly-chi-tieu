const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')

const router = express.Router()

// 1. Đăng ký tài khoản + tự động tạo 2 ví mặc định trong 1 transaction
router.post('/register', (req, res) => {
  const fullName = req.body.full_name?.trim()
  const email = req.body.email?.trim().toLowerCase()
  const password = req.body.password

  if (!fullName || !email || !password) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu' })
  }
  if (password.length < 6) {
    return res.status(400).json({ success: false, message: 'Mật khẩu phải có ít nhất 6 ký tự' })
  }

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

    const token = jwt.sign({ id: userId, email }, process.env.JWT_SECRET, { expiresIn: '7d' })

    res.status(201).json({
      success: true,
      token,
      user: { id: userId, full_name: fullName, email, currency: 'VND' },
    })
  } catch (err) {
    if (err.errcode === 2067 || err.message?.includes('UNIQUE')) {
      return res.status(400).json({ success: false, message: 'Email này đã được đăng ký' })
    }
    throw err
  }
})

// 2. Đăng nhập
router.post('/login', (req, res) => {
  const email = req.body.email?.trim().toLowerCase()
  const password = req.body.password

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập email và mật khẩu' })
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' })
  }

  const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' })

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

// 4. Đổi mật khẩu
router.put('/password', authMiddleware, (req, res) => {
  const { current_password, new_password } = req.body

  if (!current_password || !new_password || new_password.length < 6) {
    return res.status(400).json({ success: false, message: 'Mật khẩu mới phải từ 6 ký tự trở lên' })
  }

  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id)
  if (!bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không chính xác' })
  }

  const newHash = bcrypt.hashSync(new_password, 10)
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user.id)

  res.json({ success: true, message: 'Đổi mật khẩu thành công' })
})
// PUT /api/auth/profile - Cập nhật họ tên hiển thị
router.put('/profile', authMiddleware, (req, res, next) => {
  try {
    const fullName = String(req.body.full_name || '').trim()
    if (fullName.length < 2 || fullName.length > 60) {
      return res.status(400).json({ success: false, message: 'Họ tên phải từ 2 đến 60 ký tự' })
    }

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