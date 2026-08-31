const express = require('express')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const db = require('../db')

const router = express.Router()

// Đăng ký
router.post('/register', (req, res) => {
  const { email, password } = req.body

  if (!email || !password) {
    return res.status(400).json({ error: 'Thiếu email hoặc mật khẩu' })
  }

  const passwordHash = bcrypt.hashSync(password, 10) // 10 = độ phức tạp mã hóa

  try {
    const stmt = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)')
    const result = stmt.run(email, passwordHash)
    res.status(201).json({ id: result.lastInsertRowid, email })
  } catch (err) {
    // Lỗi này xảy ra khi email đã tồn tại (do ràng buộc UNIQUE trong bảng users)
    res.status(400).json({ error: 'Email đã được sử dụng' })
  }
})

// Đăng nhập
router.post('/login', (req, res) => {
  const { email, password } = req.body

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
  if (!user) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' })
  }

  const isValid = bcrypt.compareSync(password, user.password_hash)
  if (!isValid) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' })
  }

  const token = jwt.sign(
    { userId: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )

  res.json({ token, email: user.email })
})

module.exports = router