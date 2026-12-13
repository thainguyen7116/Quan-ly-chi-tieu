/**
 * API XÁC THỰC & QUẢN LÝ TÀI KHOẢN (/api/auth)
 * ------------------------------------------------------------
 * Luồng chính trong file:
 * - Đăng ký 3 bước có xác thực email thật:
 *     POST /register/send-otp   -> kiểm tra email tồn tại (MX + SMTP) & gửi OTP 6 số
 *     POST /register/verify-otp -> kiểm tra OTP đúng -> cấp `register_token` (10 phút)
 *     POST /register/complete   -> đặt mật khẩu -> tạo user + 2 ví mặc định + trả JWT
 * - Đăng nhập & phiên: POST /login, GET /me, POST /logout-all
 * - Quên mật khẩu 3 bước:
 *     POST /forgot-password -> gửi OTP 6 số về email
 *     POST /verify-otp      -> xác thực OTP -> cấp `reset_token` dùng 1 lần
 *     POST /reset-password  -> đặt mật khẩu mới + tăng `token_version` để đá phiên cũ
 * - Hồ sơ cá nhân: PUT /profile (họ tên), PUT /avatar (ảnh base64),
 *   PUT /preferences (tiền tệ, chu kỳ lương, theme sáng/tối), PUT /password, DELETE /account.
 */
// === 1. Nạp thư viện, DB, middleware & dịch vụ gửi email ===
const express = require('express')
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')
const {
  verifyEmailMailboxExists,
  sendPasswordResetOtpEmail,
  sendRegistrationOtpEmail,
} = require('../utils/mailer')

const router = express.Router()

// === 2. Schema kiểm tra dữ liệu đầu vào (Zod) ===
// Dùng cho POST /register/send-otp — yêu cầu họ tên (2-60 ký tự, tự cắt khoảng trắng) và email hợp lệ (tự viết thường)
const registerStartSchema = z.object({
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
})

// Dùng cho POST /register/complete — yêu cầu register_token đã cấp từ bước verify-otp và mật khẩu từ 6-128 ký tự
const registerCompleteSchema = z.object({
  register_token: z
    .string({ message: 'Phiên xác thực email không hợp lệ' })
    .min(1, 'Phiên xác thực email không hợp lệ'),
  password: z
    .string({ message: 'Vui lòng nhập mật khẩu' })
    .min(6, 'Mật khẩu phải có ít nhất 6 ký tự')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
})

// Dùng cho POST /register (đăng ký trực tiếp 1 bước) — kiểm tra họ tên (2-60), email chuẩn và mật khẩu (6-128)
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

// Dùng cho POST /login — kiểm tra định dạng email và mật khẩu không rỗng
const loginSchema = z.object({
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
  password: z.string({ message: 'Vui lòng nhập mật khẩu' }).min(1, 'Vui lòng nhập mật khẩu'),
})

// Dùng cho PUT /password — yêu cầu mật khẩu hiện tại không rỗng và mật khẩu mới từ 6-128 ký tự
const changePasswordSchema = z.object({
  current_password: z
    .string({ message: 'Vui lòng nhập mật khẩu hiện tại' })
    .min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  new_password: z
    .string({ message: 'Vui lòng nhập mật khẩu mới' })
    .min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự')
    .max(128, 'Mật khẩu mới tối đa 128 ký tự'),
})

// Dùng cho POST /forgot-password — yêu cầu địa chỉ email hợp lệ để gửi mã OTP đặt lại mật khẩu
const forgotPasswordSchema = z.object({
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
})

// Dùng cho POST /register/verify-otp và POST /verify-otp — kiểm tra email chuẩn và mã OTP khớp regex đúng 6 chữ số (\d{6})
const verifyOtpSchema = z.object({
  email: z
    .string({ message: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không đúng định dạng'),
  otp: z
    .string({ message: 'Vui lòng nhập mã OTP 6 số' })
    .trim()
    .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số'),
})

// Dùng cho POST /reset-password — bắt buộc mật khẩu mới (6-128 ký tự) và phải có reset_token HOẶC đủ cặp (email + otp)
const resetPasswordOtpSchema = z
  .object({
    reset_token: z.string().min(1).optional(),
    email: z
      .string({ message: 'Vui lòng nhập email' })
      .trim()
      .toLowerCase()
      .email('Email không đúng định dạng')
      .optional(),
    otp: z
      .string({ message: 'Vui lòng nhập mã OTP 6 số' })
      .trim()
      .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số')
      .optional(),
    new_password: z
      .string({ message: 'Vui lòng nhập mật khẩu mới' })
      .min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự')
      .max(128, 'Mật khẩu mới tối đa 128 ký tự'),
  })
  // Ràng buộc chéo bằng .refine(): từ chối nếu vừa thiếu reset_token vừa thiếu email/otp
  .refine((val) => Boolean(val.reset_token) || (Boolean(val.email) && Boolean(val.otp)), {
    message: 'Vui lòng xác thực mã OTP trước khi đặt lại mật khẩu',
  })

// Dùng cho PUT /profile — kiểm tra họ tên hiển thị mới từ 2-60 ký tự
const profileSchema = z.object({
  full_name: z
    .string({ message: 'Vui lòng nhập họ tên' })
    .trim()
    .min(2, 'Họ tên phải từ 2 đến 60 ký tự')
    .max(60, 'Họ tên phải từ 2 đến 60 ký tự'),
})

// Dùng cho PUT /preferences — các trường đều optional (cập nhật từng phần): tiền tệ (VND/USD), ngày đầu chu kỳ (1-28), ẩn số dư (boolean), theme (light/dark)
const preferencesSchema = z.object({
  currency: z.enum(['VND', 'USD'], { message: 'Đơn vị tiền tệ chỉ hỗ trợ VND hoặc USD' }).optional(),
  cycle_start_day: z.coerce
    .number()
    .int('Ngày bắt đầu chu kỳ phải là số nguyên')
    .min(1, 'Ngày bắt đầu chu kỳ từ 1 đến 28')
    .max(28, 'Ngày bắt đầu chu kỳ từ 1 đến 28')
    .optional(),
  hide_balance: z.boolean().optional(),
  theme: z.enum(['light', 'dark'], { message: 'Giao diện chỉ hỗ trợ chế độ sáng hoặc tối' }).optional(),
})

// Dùng cho PUT /avatar — nhận Data URL ảnh base64 (JPG/PNG/WebP/GIF, tối đa ~700KB ký tự) hoặc null để xóa ảnh đại diện
const avatarSchema = z.object({
  avatar: z
    .string({ message: 'Dữ liệu ảnh đại diện không hợp lệ' })
    .max(700_000, 'Ảnh đại diện quá lớn, vui lòng chọn ảnh nhỏ hơn')
    .regex(
      /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/,
      'Định dạng ảnh không hợp lệ (chỉ hỗ trợ JPG, PNG, WebP, GIF)'
    )
    .nullable(),
})

// Dùng cho DELETE /account — bắt buộc nhập lại mật khẩu hiện tại để xác nhận trước khi xóa vĩnh viễn tài khoản
const deleteAccountSchema = z.object({
  password: z
    .string({ message: 'Vui lòng nhập mật khẩu xác nhận' })
    .min(1, 'Vui lòng nhập mật khẩu xác nhận'),
})

// === 3. Hàm hỗ trợ (Chuẩn hóa user, kiểm tra Admin, ký JWT, băm OTP) ===
// Chuẩn hóa 1 dòng dữ liệu bảng users thành object an toàn trả về frontend (tuyệt đối không lộ password_hash hay token_version)
function serializeUser(row) {
  if (!row) return null
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    currency: row.currency || 'VND',
    cycle_start_day: row.cycle_start_day ?? 1,
    // SQLite lưu boolean dạng 0/1 -> ép sang true/false cho frontend
    hide_balance: row.hide_balance === undefined ? true : Boolean(row.hide_balance),
    avatar: row.avatar || null,
    theme: row.theme === 'dark' ? 'dark' : 'light',
    role: row.role === 'admin' ? 'admin' : 'user',
    status: row.status === 'locked' ? 'locked' : 'active',
    last_login_at: row.last_login_at || null,
    created_at: row.created_at,
  }
}

// Truy vấn thông tin an toàn của user theo ID từ bảng users và chuẩn hóa qua serializeUser
async function getSafeUserById(userId) {
  const row = await db
    .prepare(
      `SELECT id, full_name, email, currency, cycle_start_day, hide_balance, avatar, theme, role, status, last_login_at, created_at
       FROM users WHERE id = ?`
    )
    .get(userId)
  return serializeUser(row)
}

// Kiểm tra một địa chỉ email có nằm trong danh sách ADMIN_EMAILS cấu hình ở file .env hay không
function isEnvAdminEmail(email) {
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
  return envAdmins.includes(String(email || '').trim().toLowerCase())
}

// Ký JWT đăng nhập hạn 7 ngày; payload gồm id, email và `tv` (token_version) để thu hồi phiên tức thì khi đổi mật khẩu / khóa tài khoản
function signAuthToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, tv: user.token_version ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )
}

// Băm mã OTP 6 số bằng SHA-256 sang chuỗi hex trước khi lưu DB (không bao giờ lưu OTP dạng thô trong SQLite)
function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex')
}

// === 4. Route API Đăng ký & Đăng nhập ===
// 1a. Đăng ký bước 1 (POST /api/auth/register/send-otp): kiểm tra email thật & gửi mã OTP 6 số
router.post('/register/send-otp', validate(registerStartSchema), async (req, res, next) => {
  try {
    const { full_name: fullName, email } = req.body

    // Bước 1: Kiểm tra email đã tồn tại trong bảng users hay chưa (so sánh không phân biệt hoa thường)
    const existingUser = await db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
      .get(email)
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email này đã được đăng ký' })
    }

    // Bước 2: Kiểm tra tên miền MX & tồn tại hộp thư thực tế trên máy chủ nhận thư trước khi phát sinh OTP
    await verifyEmailMailboxExists(email)

    // Bước 3: Sinh ngẫu nhiên mã OTP 6 chữ số an toàn bằng crypto.randomInt, băm SHA-256 và đặt hạn 5 phút
    const otp = String(crypto.randomInt(100000, 1000000))
    const otpHash = hashOtp(otp)
    const expiresAt = Date.now() + 5 * 60 * 1000

    // Bước 4: Xóa bản ghi OTP cũ (nếu có) và chèn bản ghi mới vào registration_otps trong 1 transaction (tránh lỗi trùng UNIQUE email)
    await runTransaction(async () => {
      await db.prepare('DELETE FROM registration_otps WHERE LOWER(email) = LOWER(?)').run(email)
      await db
        .prepare(
          `INSERT INTO registration_otps (email, full_name, password_hash, otp_hash, attempts, expires_at)
           VALUES (?, ?, '', ?, 0, ?)`
        )
        .run(email, fullName, otpHash, expiresAt)
    })

    // Bước 5: Gửi email chứa mã OTP; nếu gửi thất bại thì xóa bản ghi tạm vừa lưu để tránh rác DB
    try {
      await sendRegistrationOtpEmail({ to: email, fullName, otp })
    } catch (mailErr) {
      await db.prepare('DELETE FROM registration_otps WHERE LOWER(email) = LOWER(?)').run(email)
      throw mailErr
    }

    // Bước 6: Trả thông báo gửi mã thành công cho frontend chuyển sang màn hình nhập OTP
    res.json({
      success: true,
      message: `Mã xác thực 6 số đã được gửi tới ${email}`,
    })
  } catch (err) {
    next(err)
  }
})

// 1b. Đăng ký bước 2 (POST /api/auth/register/verify-otp): đối chiếu OTP 6 số -> cấp register_token (hạn 10 phút)
router.post('/register/verify-otp', validate(verifyOtpSchema), async (req, res, next) => {
  try {
    const { email, otp } = req.body

    // Bước 1: Tìm yêu cầu đăng ký đang chờ xác thực theo email trong bảng registration_otps
    const pending = await db
      .prepare('SELECT * FROM registration_otps WHERE LOWER(email) = LOWER(?)')
      .get(email)

    // Bước 2: Kiểm tra bản ghi còn tồn tại và chưa quá thời hạn 5 phút (expires_at)
    if (!pending || pending.expires_at <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Mã xác thực đã hết hạn hoặc không tồn tại, vui lòng gửi lại mã mới',
      })
    }

    // Bước 3: Chống dò mã OTP (brute-force) — khóa nếu đã nhập sai từ 5 lần trở lên
    if (pending.attempts >= 5) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã nhập sai quá 5 lần, vui lòng gửi lại mã xác thực mới',
      })
    }

    // Bước 4: So sánh mã băm SHA-256 của OTP nhập vào với otp_hash trong DB; sai thì tăng attempts thêm 1
    if (hashOtp(otp) !== pending.otp_hash) {
      await db.prepare('UPDATE registration_otps SET attempts = attempts + 1 WHERE id = ?').run(pending.id)
      return res.status(400).json({
        success: false,
        message: 'Mã xác thực không chính xác',
      })
    }

    // Bước 5: OTP đúng -> ký JWT tạm thời (register_token, hạn 10 phút, mục đích 'register_complete') để sang bước đặt mật khẩu
    const registerToken = jwt.sign(
      { purpose: 'register_complete', otpId: pending.id, email: pending.email },
      process.env.JWT_SECRET,
      { expiresIn: '10m' }
    )

    // Bước 6: Trả về register_token cho frontend gửi kèm ở bước /register/complete
    res.json({
      success: true,
      message: 'Xác thực email thành công',
      register_token: registerToken,
    })
  } catch (err) {
    next(err)
  }
})

// 1c. Đăng ký bước 3 (POST /api/auth/register/complete): nhận mật khẩu -> tạo user + 2 ví mặc định + cấp JWT đăng nhập
router.post('/register/complete', validate(registerCompleteSchema), async (req, res, next) => {
  try {
    const { register_token: registerToken, password } = req.body

    // Bước 1: Giải mã và xác minh chữ ký/thời hạn của register_token
    let payload
    try {
      payload = jwt.verify(registerToken, process.env.JWT_SECRET)
    } catch {
      return res.status(400).json({
        success: false,
        message: 'Phiên xác thực email đã hết hạn, vui lòng xác thực lại',
      })
    }

    // Bước 2: Đảm bảo token đúng mục đích 'register_complete' (ngăn dùng nhầm JWT đăng nhập hoặc reset_token)
    if (payload?.purpose !== 'register_complete' || !payload.otpId || !payload.email) {
      return res.status(400).json({
        success: false,
        message: 'Phiên xác thực email không hợp lệ',
      })
    }

    // Bước 3: Đối chiếu bản ghi OTP tương ứng trong DB (đảm bảo mỗi register_token chỉ dùng hoàn tất đăng ký 1 lần)
    const pending = await db
      .prepare('SELECT * FROM registration_otps WHERE id = ? AND LOWER(email) = LOWER(?)')
      .get(payload.otpId, payload.email)

    if (!pending) {
      return res.status(400).json({
        success: false,
        message: 'Mã xác thực đã được sử dụng hoặc không còn hiệu lực',
      })
    }

    // Bước 4: Băm mật khẩu bằng bcrypt (cost factor = 10)
    const passwordHash = bcrypt.hashSync(password, 10)

    // Bước 5: Chạy transaction tạo user + tạo 2 ví khởi tạo + xóa OTP tạm để đảm bảo đồng bộ dữ liệu tuyệt đối
    const userId = await runTransaction(async () => {
      // Tài khoản đầu tiên của hệ thống hoặc email có trong ADMIN_EMAILS sẽ tự động nhận quyền 'admin'
      const existingUsersCount = (await db.prepare('SELECT COUNT(*) as count FROM users').get()).count
      const assignedRole = existingUsersCount === 0 || isEnvAdminEmail(pending.email) ? 'admin' : 'user'

      // Chèn bản ghi tài khoản mới vào bảng users (mặc định hide_balance = 1, status = 'active')
      const userRes = await db
        .prepare(
          `INSERT INTO users (full_name, email, password_hash, hide_balance, role, status, last_login_at)
           VALUES (?, ?, ?, 1, ?, 'active', CURRENT_TIMESTAMP)`
        )
        .run(pending.full_name, pending.email, passwordHash, assignedRole)

      const newUserId = Number(userRes.lastInsertRowid)

      // Tạo sẵn 2 ví mặc định ("Tiền mặt" và "Ngân hàng") với số dư ban đầu 0đ
      const insertWallet = db.prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, 0, ?, ?)'
      )
      await insertWallet.run(newUserId, 'Tiền mặt', 'cash', 'banknote', '#2D7A63')
      await insertWallet.run(newUserId, 'Ngân hàng', 'bank', 'landmark', '#2563EB')

      // Xóa bản ghi OTP đăng ký sau khi đã tạo tài khoản thành công để vô hiệu hóa register_token
      await db.prepare('DELETE FROM registration_otps WHERE id = ?').run(pending.id)

      return newUserId
    })

    // Bước 6: Ký JWT đăng nhập (token_version khởi đầu = 0) và trả mã 201 Created kèm token + thông tin user an toàn
    const token = signAuthToken({ id: userId, email: pending.email, token_version: 0 })

    res.status(201).json({
      success: true,
      token,
      user: await getSafeUserById(userId),
    })
  } catch (err) {
    // Bắt lỗi vi phạm ràng buộc UNIQUE email (mã lỗi SQLite 2067) trong trường hợp có request đăng ký đồng thời
    if (err.errcode === 2067 || err.message?.includes('UNIQUE')) {
      return res.status(400).json({ success: false, message: 'Email này đã được đăng ký' })
    }
    next(err)
  }
})

// 1. Đăng ký tài khoản trực tiếp 1 bước (POST /api/auth/register) + tạo 2 ví mặc định trong 1 transaction
router.post('/register', validate(registerSchema), async (req, res, next) => {
  const { full_name: fullName, email, password } = req.body
  // Bước 1: Băm mật khẩu người dùng bằng bcrypt với 10 vòng salt
  const passwordHash = bcrypt.hashSync(password, 10)

  try {
    // Bước 2: Dùng transaction để chèn user vào bảng users và tạo 2 ví mặc định trong bảng wallets cùng lúc
    const userId = await runTransaction(async () => {
      // Cấp quyền Admin nếu đây là người dùng đầu tiên hoặc email nằm trong biến môi trường ADMIN_EMAILS
      const existingUsersCount = (await db.prepare('SELECT COUNT(*) as count FROM users').get()).count
      const assignedRole = existingUsersCount === 0 || isEnvAdminEmail(email) ? 'admin' : 'user'

      const userRes = await db
        .prepare(
          `INSERT INTO users (full_name, email, password_hash, hide_balance, role, status, last_login_at)
           VALUES (?, ?, ?, 1, ?, 'active', CURRENT_TIMESTAMP)`
        )
        .run(fullName, email, passwordHash, assignedRole)

      const newUserId = Number(userRes.lastInsertRowid)

      // Khởi tạo sẵn 2 ví cơ bản giúp người dùng có thể ghi giao dịch ngay sau khi đăng ký
      const insertWallet = db.prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, 0, ?, ?)'
      )
      await insertWallet.run(newUserId, 'Tiền mặt', 'cash', 'banknote', '#2D7A63')
      await insertWallet.run(newUserId, 'Ngân hàng', 'bank', 'landmark', '#2563EB')

      return newUserId
    })

    // Bước 3: Ký JWT đăng nhập và trả về 201 Created cùng token + hồ sơ user an toàn
    const token = signAuthToken({ id: userId, email, token_version: 0 })

    res.status(201).json({
      success: true,
      token,
      user: await getSafeUserById(userId),
    })
  } catch (err) {
    // Bắt lỗi trùng email (SQLite CONSTRAINT_UNIQUE = 2067) để báo lỗi 400 thân thiện
    if (err.errcode === 2067 || err.message?.includes('UNIQUE')) {
      return res.status(400).json({ success: false, message: 'Email này đã được đăng ký' })
    }
    next(err)
  }
})

// 2. Đăng nhập bằng Email & Mật khẩu (POST /api/auth/login)
router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body

    // Bước 1: Tìm tài khoản trong bảng users theo email và đối chiếu mật khẩu bằng bcrypt.compareSync
    const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      // Trả thông báo chung (không tiết lộ email có tồn tại hay không) nhằm chống dò tài khoản
      return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' })
    }

    // Bước 2: Từ chối đăng nhập bằng mã 403 nếu tài khoản đang ở trạng thái bị Admin khóa
    if (user.status === 'locked') {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.',
      })
    }

    // Bước 3: Ghi nhận thời điểm đăng nhập gần nhất (phục vụ thống kê hoạt động bên trang Admin)
    await db.prepare('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?').run(user.id)

    // Bước 4: Ký JWT mang theo token_version hiện tại và trả về { success, token, user }
    const token = signAuthToken(user)
    res.json({
      success: true,
      token,
      user: await getSafeUserById(user.id),
    })
  } catch (err) {
    next(err)
  }
})

// === 5. Route API Quên mật khẩu (3 bước OTP) ===
// 3. Quên mật khẩu bước 1 (POST /api/auth/forgot-password): tạo và gửi mã OTP 6 số về Email
router.post('/forgot-password', validate(forgotPasswordSchema), async (req, res, next) => {
  try {
    const { email } = req.body

    // Bước 1: Tìm tài khoản theo email trong bảng users; không có thì báo 404
    const user = await db
      .prepare('SELECT id, full_name, email FROM users WHERE LOWER(email) = LOWER(?)')
      .get(email)
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Email này chưa được đăng ký trong hệ thống',
      })
    }

    // Bước 2: Sinh OTP 6 số an toàn bằng crypto.randomInt, băm SHA-256 và đặt hạn sử dụng 5 phút
    const otp = String(crypto.randomInt(100000, 1000000))
    const otpHash = hashOtp(otp)
    const expiresAt = Date.now() + 5 * 60 * 1000

    // Bước 3: Xóa mọi OTP quên mật khẩu cũ của user và lưu mã mới vào bảng password_reset_otps trong 1 transaction
    await runTransaction(async () => {
      await db.prepare('DELETE FROM password_reset_otps WHERE user_id = ?').run(user.id)
      await db
        .prepare(
          `INSERT INTO password_reset_otps (user_id, channel, target, otp_hash, attempts, expires_at)
           VALUES (?, 'email', ?, ?, 0, ?)`
        )
        .run(user.id, user.email, otpHash, expiresAt)
    })

    // Bước 4: Gửi email chứa OTP; nếu gửi thất bại thì dọn ngay bản ghi OTP vừa chèn để tránh tồn đọng
    try {
      await sendPasswordResetOtpEmail({
        to: user.email,
        fullName: user.full_name,
        otp,
      })
    } catch (mailErr) {
      await db.prepare('DELETE FROM password_reset_otps WHERE user_id = ?').run(user.id)
      throw mailErr
    }

    // Bước 5: Trả phản hồi thành công về frontend để mở màn hình nhập mã OTP
    res.json({
      success: true,
      message: `Mã OTP 6 số đã được gửi tới ${user.email}`,
    })
  } catch (err) {
    next(err)
  }
})

// 3b. Quên mật khẩu bước 2 (POST /api/auth/verify-otp): xác thực OTP 6 số -> cấp reset_token (hạn 10 phút)
router.post('/verify-otp', validate(verifyOtpSchema), async (req, res, next) => {
  try {
    const { email, otp } = req.body
    // Bước 1: Tìm user tương ứng với email trong bảng users
    const user = await db.prepare('SELECT id FROM users WHERE email = ?').get(email)

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP không chính xác hoặc đã hết hạn',
      })
    }

    // Bước 2: Lấy bản ghi OTP mới nhất chưa được sử dụng (used_at IS NULL) của user từ bảng password_reset_otps
    const record = await db
      .prepare(
        `SELECT * FROM password_reset_otps
         WHERE user_id = ? AND used_at IS NULL
         ORDER BY id DESC LIMIT 1`
      )
      .get(user.id)

    // Bước 3: Kiểm tra mã OTP còn tồn tại và chưa quá hạn 5 phút
    if (!record || record.expires_at <= Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'Mã OTP đã hết hạn, vui lòng yêu cầu mã mới',
      })
    }

    // Bước 4: Giới hạn tối đa 5 lần nhập sai để chống tấn công đoán mã OTP
    if (record.attempts >= 5) {
      return res.status(400).json({
        success: false,
        message: 'Bạn đã nhập sai quá 5 lần, vui lòng yêu cầu mã OTP mới',
      })
    }

    // Bước 5: So sánh SHA-256 của mã nhập vào với otp_hash; sai thì tăng attempts thêm 1 và trả 400
    if (hashOtp(otp) !== record.otp_hash) {
      await db.prepare('UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = ?').run(record.id)
      return res.status(400).json({
        success: false,
        message: 'Mã OTP không chính xác',
      })
    }

    // Bước 6: Ký JWT tạm (reset_token, hạn 10 phút, purpose = 'password_reset') gắn với uid & otpId
    const resetToken = jwt.sign(
      { purpose: 'password_reset', uid: user.id, otpId: record.id },
      process.env.JWT_SECRET,
      { expiresIn: '10m' }
    )

    // Bước 7: Trả reset_token cho frontend chuyển sang bước nhập mật khẩu mới
    res.json({
      success: true,
      message: 'Xác thực mã OTP thành công',
      reset_token: resetToken,
    })
  } catch (err) {
    next(err)
  }
})

// 4. Quên mật khẩu bước 3 (POST /api/auth/reset-password): đặt mật khẩu mới bằng reset_token hoặc trực tiếp email + otp
router.post('/reset-password', validate(resetPasswordOtpSchema), async (req, res, next) => {
  try {
    const { reset_token: resetToken, email, otp, new_password } = req.body

    // Hai biến lưu ID tài khoản và ID bản ghi OTP sẽ được đánh dấu đã sử dụng sau khi xác thực thành công
    let targetUserId = null
    let targetRecordId = null

    if (resetToken) {
      // Nhánh A (ưu tiên): Xác thực thông qua reset_token nhận từ bước /verify-otp
      let payload
      try {
        payload = jwt.verify(resetToken, process.env.JWT_SECRET)
      } catch {
        return res.status(400).json({
          success: false,
          message: 'Phiên xác thực OTP đã hết hạn, vui lòng xác thực lại',
        })
      }

      // Kiểm tra đúng mục đích token là 'password_reset' và có đủ uid + otpId
      if (payload?.purpose !== 'password_reset' || !payload.uid || !payload.otpId) {
        return res.status(400).json({
          success: false,
          message: 'Phiên xác thực OTP không hợp lệ',
        })
      }

      // Xác nhận bản ghi OTP trong DB vẫn chưa từng được dùng (used_at IS NULL) để đảm bảo reset_token chỉ dùng 1 lần
      const record = await db
        .prepare(
          `SELECT id, user_id FROM password_reset_otps
           WHERE id = ? AND user_id = ? AND used_at IS NULL`
        )
        .get(payload.otpId, payload.uid)

      if (!record) {
        return res.status(400).json({
          success: false,
          message: 'Mã OTP đã được sử dụng hoặc không còn hiệu lực',
        })
      }

      targetUserId = record.user_id
      targetRecordId = record.id
    } else {
      // Nhánh B (tương thích ngược): Xác thực trực tiếp bằng cặp email + otp mà không cần qua bước /verify-otp
      const user = await db.prepare('SELECT id FROM users WHERE email = ?').get(email)

      if (!user) {
        return res.status(400).json({
          success: false,
          message: 'Mã OTP không chính xác hoặc đã hết hạn',
        })
      }

      // Lấy OTP mới nhất chưa sử dụng của user
      const record = await db
        .prepare(
          `SELECT * FROM password_reset_otps
           WHERE user_id = ? AND used_at IS NULL
           ORDER BY id DESC LIMIT 1`
        )
        .get(user.id)

      // Kiểm tra hết hạn (5 phút) và giới hạn 5 lần nhập sai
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

      // Kiểm tra khớp mã băm OTP; sai thì cộng dồn số lần thử sai
      if (hashOtp(otp) !== record.otp_hash) {
        await db.prepare('UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = ?').run(record.id)
        return res.status(400).json({
          success: false,
          message: 'Mã OTP không chính xác',
        })
      }

      targetUserId = user.id
      targetRecordId = record.id
    }

    // Bước cuối 1: Băm mật khẩu mới bằng bcrypt (10 vòng salt)
    const newHash = bcrypt.hashSync(new_password, 10)

    // Bước cuối 2: Thực hiện trong 1 transaction để đổi mật khẩu + tăng token_version (đá toàn bộ phiên cũ) + đánh dấu OTP đã dùng đồng thời
    await runTransaction(async () => {
      await db
        .prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
        .run(newHash, targetUserId)
      await db
        .prepare('UPDATE password_reset_otps SET used_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(targetRecordId)
    })
    authMiddleware.invalidateCache(targetUserId)

    // Bước cuối 3: Trả thông báo thành công để người dùng quay lại trang đăng nhập
    res.json({
      success: true,
      message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    })
  } catch (err) {
    next(err)
  }
})

// === 6. Route API Hồ sơ cá nhân & Bảo mật phiên (yêu cầu authMiddleware) ===
// 5. Lấy thông tin người dùng hiện tại (GET /api/auth/me)
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    // Đọc hồ sơ an toàn từ bảng users theo req.user.id đã được authMiddleware xác thực
    const user = await getSafeUserById(req.user.id)
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }
    res.json({ success: true, user })
  } catch (err) {
    next(err)
  }
})

// 6. Đổi mật khẩu khi đang đăng nhập (PUT /api/auth/password)
router.put('/password', authMiddleware, validate(changePasswordSchema), async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body

    // Bước 1: Không cho phép đặt mật khẩu mới giống hệt mật khẩu hiện tại
    if (current_password === new_password) {
      return res
        .status(400)
        .json({ success: false, message: 'Mật khẩu mới không được trùng mật khẩu hiện tại' })
    }

    // Bước 2: Lấy password_hash và token_version hiện tại của user để xác minh mật khẩu cũ
    const user = await db
      .prepare('SELECT id, email, password_hash, token_version FROM users WHERE id = ?')
      .get(req.user.id)

    if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
      return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không chính xác' })
    }

    // Bước 3: Băm mật khẩu mới và tăng token_version thêm 1 để vô hiệu hóa toàn bộ phiên trên các thiết bị khác
    const newHash = bcrypt.hashSync(new_password, 10)
    const nextVersion = (user.token_version ?? 0) + 1

    await db
      .prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?')
      .run(newHash, nextVersion, req.user.id)
    authMiddleware.invalidateCache(req.user.id)

    // Bước 4: Cấp lại JWT mới gắn nextVersion để thiết bị hiện tại không bị đăng xuất
    const token = signAuthToken({ id: user.id, email: user.email, token_version: nextVersion })

    res.json({ success: true, message: 'Đổi mật khẩu thành công', token })
  } catch (err) {
    next(err)
  }
})

// 7. Cập nhật họ tên hiển thị (PUT /api/auth/profile)
router.put('/profile', authMiddleware, validate(profileSchema), async (req, res, next) => {
  try {
    const { full_name: fullName } = req.body

    // Cập nhật cột full_name trong bảng users và trả về hồ sơ user mới nhất
    await db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName, req.user.id)
    res.json({ success: true, data: await getSafeUserById(req.user.id) })
  } catch (err) {
    next(err)
  }
})

// 7b. Cập nhật hoặc xóa ảnh đại diện (PUT /api/auth/avatar)
router.put('/avatar', authMiddleware, validate(avatarSchema), async (req, res, next) => {
  try {
    const { avatar } = req.body

    // Lưu chuỗi base64 Data URL (hoặc null để gỡ ảnh) vào cột avatar của bảng users
    await db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar, req.user.id)
    res.json({
      success: true,
      message: avatar ? 'Đã cập nhật ảnh đại diện' : 'Đã xóa ảnh đại diện',
      data: await getSafeUserById(req.user.id),
    })
  } catch (err) {
    next(err)
  }
})

// 8. Cập nhật tùy chọn cá nhân (PUT /api/auth/preferences)
router.put('/preferences', authMiddleware, validate(preferencesSchema), async (req, res, next) => {
  try {
    // Bước 1: Đọc các tùy chọn hiện tại từ DB để giữ nguyên những trường frontend không gửi lên
    const current = await db
      .prepare('SELECT currency, cycle_start_day, hide_balance, theme FROM users WHERE id = ?')
      .get(req.user.id)

    if (!current) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Gộp giá trị mới gửi lên với giá trị hiện tại (chuyển boolean hide_balance sang 1/0 cho SQLite)
    const nextCurrency = req.body.currency ?? current.currency ?? 'VND'
    const nextCycleStartDay = req.body.cycle_start_day ?? current.cycle_start_day ?? 1
    const nextHideBalance =
      req.body.hide_balance !== undefined ? (req.body.hide_balance ? 1 : 0) : current.hide_balance ?? 1
    const nextTheme = req.body.theme ?? current.theme ?? 'light'

    // Bước 3: Lưu lại 4 tùy chọn vào bảng users và trả về đối tượng user sau khi cập nhật
    await db
      .prepare(
        'UPDATE users SET currency = ?, cycle_start_day = ?, hide_balance = ?, theme = ? WHERE id = ?'
      )
      .run(nextCurrency, nextCycleStartDay, nextHideBalance, nextTheme, req.user.id)

    res.json({ success: true, data: await getSafeUserById(req.user.id) })
  } catch (err) {
    next(err)
  }
})

// 9. Đăng xuất khỏi tất cả các thiết bị khác (POST /api/auth/logout-all)
router.post('/logout-all', authMiddleware, async (req, res, next) => {
  try {
    // Bước 1: Lấy token_version hiện tại của tài khoản
    const user = await db
      .prepare('SELECT id, email, token_version FROM users WHERE id = ?')
      .get(req.user.id)
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Tăng token_version lên 1 -> toàn bộ JWT đã cấp trên các thiết bị khác sẽ lập tức bị từ chối ở authMiddleware
    const nextVersion = (user.token_version ?? 0) + 1
    await db.prepare('UPDATE users SET token_version = ? WHERE id = ?').run(nextVersion, req.user.id)
    authMiddleware.invalidateCache(req.user.id)

    // Bước 3: Ký và trả JWT mới cho riêng phiên hiện tại để người dùng tiếp tục sử dụng bình thường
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

// 10. Xóa vĩnh viễn tài khoản cá nhân (DELETE /api/auth/account)
router.delete('/account', authMiddleware, validate(deleteAccountSchema), async (req, res, next) => {
  try {
    const { password } = req.body
    // Bước 1: Lấy password_hash của user và bắt buộc xác nhận đúng mật khẩu hiện tại trước khi xóa dữ liệu
    const user = await db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user.id)

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(400).json({ success: false, message: 'Mật khẩu xác nhận không chính xác' })
    }

    // Bước 2: Xóa toàn bộ dữ liệu trong 1 transaction:
    // - Phải xóa bảng transactions trước vì có khóa ngoại ON DELETE RESTRICT trỏ tới wallets
    // - Sau đó xóa bản ghi trong bảng users (SQLite tự động ON DELETE CASCADE xóa tiếp wallets, categories riêng, budgets, OTPs)
    await runTransaction(async () => {
      await db.prepare('DELETE FROM transactions WHERE user_id = ?').run(req.user.id)
      await db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id)
    })
    authMiddleware.invalidateCache(req.user.id)

    // Bước 3: Trả xác nhận đã xóa tài khoản hoàn toàn
    res.json({ success: true, message: 'Đã xóa tài khoản vĩnh viễn' })
  } catch (err) {
    next(err)
  }
})

module.exports = router
