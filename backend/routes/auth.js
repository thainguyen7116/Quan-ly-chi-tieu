const express = require('express')
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')
const { sendPasswordResetEmail } = require('../utils/mailer')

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

const forgotPasswordSchema = z.object({
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
})

const resetPasswordSchema = z.object({
  token: z.string({ message: 'Thiếu mã xác nhận' }).trim().min(10, 'Mã xác nhận không hợp lệ'),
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

const preferencesSchema = z.object({
  currency: z.enum(['VND', 'USD'], { message: 'Đơn vị tiền tệ chỉ hỗ trợ VND hoặc USD' }).optional(),
  cycle_start_day: z.coerce
    .number()
    .int('Ngày bắt đầu chu kỳ phải là số nguyên')
    .min(1, 'Ngày bắt đầu chu kỳ từ 1 đến 28')
    .max(28, 'Ngày bắt đầu chu kỳ từ 1 đến 28')
    .optional(),
  hide_balance: z.boolean().optional(),
})

const deleteAccountSchema = z.object({
  password: z.string({ message: 'Vui lòng nhập mật khẩu xác nhận' }).min(1, 'Vui lòng nhập mật khẩu xác nhận'),
})

function serializeUser(row) {
  if (!row) return null
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    currency: row.currency || 'VND',
    cycle_start_day: row.cycle_start_day ?? 1,
    hide_balance: Boolean(row.hide_balance),
    created_at: row.created_at,
  }
}

function getSafeUserById(userId) {
  const row = db
    .prepare(
      'SELECT id, full_name, email, currency, cycle_start_day, hide_balance, created_at FROM users WHERE id = ?'
    )
    .get(userId)
  return serializeUser(row)
}

function signAuthToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, tv: user.token_version ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )
}

function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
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
      user: getSafeUserById(userId),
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
    user: serializeUser(user),
  })
})

// 3. Quên mật khẩu - tạo link đặt lại có hiệu lực 15 phút
router.post('/forgot-password', validate(forgotPasswordSchema), async (req, res, next) => {
  try {
    const { email } = req.body
    const genericMessage =
      'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.'

    const user = db.prepare('SELECT id, full_name, email FROM users WHERE email = ?').get(email)
    if (!user) {
      return res.json({ success: true, message: genericMessage })
    }

    const rawToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = hashResetToken(rawToken)
    const expiresAt = Date.now() + 15 * 60 * 1000 // 15 phút

    runTransaction(() => {
      db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(user.id)
      db.prepare(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)'
      ).run(user.id, tokenHash, expiresAt)
    })

    const clientBaseUrl = (process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')
      .map((u) => u.trim().replace(/\/+$/, ''))
      .filter(Boolean)[0]

    const resetUrl = `${clientBaseUrl}/reset-password?token=${rawToken}`
    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      resetUrl,
    })

    const response = { success: true, message: genericMessage }
    if (!mailResult.sent && process.env.NODE_ENV !== 'production') {
      response.dev_reset_url = resetUrl
    }

    res.json(response)
  } catch (err) {
    next(err)
  }
})

// 4. Đặt lại mật khẩu bằng token
router.post('/reset-password', validate(resetPasswordSchema), (req, res, next) => {
  try {
    const { token, new_password } = req.body
    const tokenHash = hashResetToken(token)

    const record = db
      .prepare(
        `SELECT id, user_id FROM password_reset_tokens
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`
      )
      .get(tokenHash, Date.now())

    if (!record) {
      return res.status(400).json({
        success: false,
        message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn',
      })
    }

    const newHash = bcrypt.hashSync(new_password, 10)

    runTransaction(() => {
      db.prepare(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?'
      ).run(newHash, record.user_id)
      db.prepare('UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = ?').run(
        record.id
      )
    })

    res.json({
      success: true,
      message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    })
  } catch (err) {
    next(err)
  }
})

// 5. Lấy thông tin người dùng hiện tại (Frontend gọi khi F5 tải lại trang)
router.get('/me', authMiddleware, (req, res) => {
  const user = getSafeUserById(req.user.id)
  if (!user) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
  }
  res.json({ success: true, user })
})

// 6. Đổi mật khẩu (tăng token_version để vô hiệu hóa phiên cũ trên thiết bị khác)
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

// 7. PUT /api/auth/profile - Cập nhật họ tên hiển thị
router.put('/profile', authMiddleware, validate(profileSchema), (req, res, next) => {
  try {
    const { full_name: fullName } = req.body

    db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName, req.user.id)
    res.json({ success: true, data: getSafeUserById(req.user.id) })
  } catch (err) {
    next(err)
  }
})

// 8. PUT /api/auth/preferences - Cập nhật tùy chọn hiển thị & chu kỳ
router.put('/preferences', authMiddleware, validate(preferencesSchema), (req, res, next) => {
  try {
    const current = db
      .prepare('SELECT currency, cycle_start_day, hide_balance FROM users WHERE id = ?')
      .get(req.user.id)

    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    const nextCurrency = req.body.currency ?? current.currency ?? 'VND'
    const nextCycleStartDay = req.body.cycle_start_day ?? current.cycle_start_day ?? 1
    const nextHideBalance =
      req.body.hide_balance !== undefined ? (req.body.hide_balance ? 1 : 0) : current.hide_balance ?? 0

    db.prepare(
      'UPDATE users SET currency = ?, cycle_start_day = ?, hide_balance = ? WHERE id = ?'
    ).run(nextCurrency, nextCycleStartDay, nextHideBalance, req.user.id)

    res.json({ success: true, data: getSafeUserById(req.user.id) })
  } catch (err) {
    next(err)
  }
})

// 9. POST /api/auth/logout-all - Đăng xuất khỏi tất cả các thiết bị khác
router.post('/logout-all', authMiddleware, (req, res, next) => {
  try {
    const user = db.prepare('SELECT id, email, token_version FROM users WHERE id = ?').get(req.user.id)
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    const nextVersion = (user.token_version ?? 0) + 1
    db.prepare('UPDATE users SET token_version = ? WHERE id = ?').run(nextVersion, req.user.id)

    const token = signAuthToken({ id: user.id, email: user.email, token_version: nextVersion })
    res.json({
      success: true,
      message: 'Đã đăng xuất khỏi tất cả các thiết bị khác',
      token,
    })
  } catch (err) {
    next(err)
  }
})

// 10. DELETE /api/auth/account - Xóa vĩnh viễn tài khoản
router.delete('/account', authMiddleware, validate(deleteAccountSchema), (req, res, next) => {
  try {
    const { password } = req.body
    const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id)

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(400).json({ success: false, message: 'Mật khẩu xác nhận không chính xác' })
    }

    runTransaction(() => {
      db.prepare('DELETE FROM transactions WHERE user_id = ?').run(req.user.id)
      db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id)
    })

    res.json({ success: true, message: 'Đã xóa tài khoản vĩnh viễn' })
  } catch (err) {
    next(err)
  }
})

module.exports = router