const express = require('express')
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')
const { sendPasswordResetOtpEmail } = require('../utils/mailer')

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

const resetPasswordOtpSchema = z.object({
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
  otp: z
    .string({ message: 'Vui lòng nhập mã OTP 6 số' })
    .trim()
    .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số'),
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
  password: z
    .string({ message: 'Vui lòng nhập mật khẩu xác nhận' })
    .min(1, 'Vui lòng nhập mật khẩu xác nhận'),
})

function serializeUser(row) {
  if (!row) return null
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    currency: row.currency || 'VND',
    cycle_start_day: row.cycle_start_day ?? 1,
    hide_balance: row.hide_balance === undefined ? true : Boolean(row.hide_balance),
    created_at: row.created_at,
  }
}

function getSafeUserById(userId) {
  const row = db
    .prepare(
      `SELECT id, full_name, email, currency, cycle_start_day, hide_balance, created_at
       FROM users WHERE id = ?`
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

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex')
}

// 1. Đăng ký tài khoản + tự động tạo 2 ví mặc định trong 1 transaction
router.post('/register', validate(registerSchema), (req, res, next) => {
  const { full_name: fullName, email, password } = req.body
  const passwordHash = bcrypt.hashSync(password, 10)

  try {
    const userId = runTransaction(() => {
      const userRes = db
        .prepare('INSERT INTO users (full_name, email, password_hash, hide_balance) VALUES (?, ?, ?, 1)')
        .run(fullName, email, passwordHash)

      const newUserId = Number(userRes.lastInsertRowid)

      const insertWallet = db.prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, 0, ?, ?)'
      )
      insertWallet.run(newUserId, 'Tiền mặt', 'cash', 'banknote', '#2D7A63')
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

// 2. Đăng nhập bằng Email & Mật khẩu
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

// 3. Quên mật khẩu - gửi OTP 6 số về Email
router.post('/forgot-password', validate(forgotPasswordSchema), async (req, res, next) => {
  try {
    const { email } = req.body
    const genericMessage =
      'Nếu email tồn tại trong hệ thống, mã OTP 6 số đã được gửi về hộp thư của bạn.'

    const user = db.prepare('SELECT id, full_name, email FROM users WHERE email = ?').get(email)
    if (!user) {
      return res.json({ success: true, message: genericMessage })
    }

    const otp = String(crypto.randomInt(100000, 1000000))
    const otpHash = hashOtp(otp)
    const expiresAt = Date.now() + 5 * 60 * 1000

    runTransaction(() => {
      db.prepare('DELETE FROM password_reset_otps WHERE user_id = ?').run(user.id)
      db.prepare(
        `INSERT INTO password_reset_otps (user_id, channel, target, otp_hash, attempts, expires_at)
         VALUES (?, 'email', ?, ?, 0, ?)`
      ).run(user.id, email, otpHash, expiresAt)
    })

    await sendPasswordResetOtpEmail({
      to: user.email,
      fullName: user.full_name,
      otp,
    })

    res.json({ success: true, message: genericMessage })
  } catch (err) {
    next(err)
  }
})

// 4. Đặt lại mật khẩu bằng mã OTP 6 số
router.post('/reset-password', validate(resetPasswordOtpSchema), (req, res, next) => {
  try {
    const { email, otp, new_password } = req.body
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email)

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP không chính xác hoặc đã hết hạn',
      })
    }

    const record = db
      .prepare(
        `SELECT * FROM password_reset_otps
         WHERE user_id = ? AND used_at IS NULL
         ORDER BY id DESC LIMIT 1`
      )
      .get(user.id)

    if (!record || record.expires_at <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP đã hết hạn, vui lòng yêu cầu mã mới',
      })
    }

    if (record.attempts >= 5) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã nhập sai quá 5 lần, vui lòng yêu cầu mã OTP mới',
      })
    }

    if (hashOtp(otp) !== record.otp_hash) {
      db.prepare('UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = ?').run(record.id)
      return res.status(400).json({
        success: false,
        message: 'Mã OTP không chính xác',
      })
    }

    const newHash = bcrypt.hashSync(new_password, 10)

    runTransaction(() => {
      db.prepare(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?'
      ).run(newHash, user.id)
      db.prepare('UPDATE password_reset_otps SET used_at = CURRENT_TIMESTAMP WHERE id = ?').run(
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

// 5. Lấy thông tin người dùng hiện tại
router.get('/me', authMiddleware, (req, res) => {
  const user = getSafeUserById(req.user.id)
  if (!user) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
  }
  res.json({ success: true, user })
})

// 6. Đổi mật khẩu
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

// 7. Cập nhật họ tên hiển thị
router.put('/profile', authMiddleware, validate(profileSchema), (req, res, next) => {
  try {
    const { full_name: fullName } = req.body

    db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName, req.user.id)
    res.json({ success: true, data: getSafeUserById(req.user.id) })
  } catch (err) {
    next(err)
  }
})

// 8. Cập nhật tùy chọn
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
      req.body.hide_balance !== undefined ? (req.body.hide_balance ? 1 : 0) : current.hide_balance ?? 1

    db.prepare(
      'UPDATE users SET currency = ?, cycle_start_day = ?, hide_balance = ? WHERE id = ?'
    ).run(nextCurrency, nextCycleStartDay, nextHideBalance, req.user.id)

    res.json({ success: true, data: getSafeUserById(req.user.id) })
  } catch (err) {
    next(err)
  }
})

// 9. Đăng xuất khỏi các thiết bị khác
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

// 10. Xóa vĩnh viễn tài khoản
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
