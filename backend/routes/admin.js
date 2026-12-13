/**
 * API QUẢN TRỊ HỆ THỐNG & NGƯỜI DÙNG (/api/admin)
 * ------------------------------------------------------------
 * Bảo vệ 2 lớp: `authMiddleware` (đã đăng nhập) + `requireAdmin` (role === 'admin').
 * Mọi hành động nhạy cảm (đổi quyền, khóa/mở khóa, đăng xuất thiết bị, đặt lại mật khẩu, xóa user)
 * đều ghi lại vào bảng `admin_audit_logs` và có cơ chế bảo vệ chống tự khóa / tự hạ quyền Admin cuối cùng.
 *
 * Danh sách endpoint:
 * - GET    /overview               -> thống kê tổng tài khoản, hoạt động, giao dịch toàn hệ thống
 * - GET    /users                  -> danh sách user có tìm kiếm, lọc role/status, sắp xếp & phân trang
 * - GET    /users/:id              -> chi tiết 1 user + lịch sử tác động gần đây
 * - PATCH  /users/:id/role         -> nâng/hạ quyền admin <-> user
 * - PATCH  /users/:id/status       -> khóa / mở khóa tài khoản (khi khóa sẽ tăng token_version để đá phiên ngay)
 * - POST   /users/:id/force-logout -> thu hồi toàn bộ phiên đăng nhập của user
 * - POST   /users/:id/reset-password -> đặt lại mật khẩu (tự sinh hoặc nhập tay)
 * - DELETE /users/:id              -> xóa vĩnh viễn user thường (phải hạ quyền nếu là admin)
 * - GET    /audit-logs             -> xem nhật ký thao tác quản trị
 */
// === 1. Khởi tạo router & áp dụng bảo vệ 2 lớp cho toàn bộ /api/admin ===
const express = require('express')
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const requireAdmin = require('../middleware/requireAdmin')
const validate = require('../middleware/validate')

const router = express.Router()

// Bắt buộc mọi route trong file này đều phải đi qua kiểm tra JWT hợp lệ rồi mới kiểm tra role === 'admin'
router.use(authMiddleware, requireAdmin)

// === 2. Schema kiểm tra dữ liệu đầu vào (Zod) ===
// Dùng cho PATCH /users/:id/role — chỉ chấp nhận 2 vai trò hợp lệ là 'admin' hoặc 'user'
const updateRoleSchema = z.object({
  role: z.enum(['admin', 'user'], { message: 'Vai trò chỉ hỗ trợ admin hoặc user' }),
})

// Dùng cho PATCH /users/:id/status — chỉ chấp nhận trạng thái 'active' (hoạt động) hoặc 'locked' (bị khóa)
const updateStatusSchema = z.object({
  status: z.enum(['active', 'locked'], { message: 'Trạng thái chỉ hỗ trợ active hoặc locked' }),
})

// Dùng cho POST /users/:id/reset-password — new_password không bắt buộc (6-128 ký tự nếu nhập tay, bỏ trống sẽ tự sinh ngẫu nhiên)
const adminResetPasswordSchema = z.object({
  new_password: z
    .string({ message: 'Vui lòng nhập mật khẩu mới' })
    .min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự')
    .max(128, 'Mật khẩu tối đa 128 ký tự')
    .optional(),
})

// === 3. Hàm hỗ trợ (Ghi nhật ký quản trị, sinh mật khẩu tạm, truy vấn hồ sơ user) ===
// Ghi 1 dòng lịch sử thao tác quản trị vào bảng admin_audit_logs (lưu cả email mục tiêu để vẫn tra được sau khi xóa user)
async function logAdminAction(adminId, targetUser, action, detail = '') {
  await db
    .prepare(
      `INSERT INTO admin_audit_logs (admin_id, target_user_id, target_email, action, detail)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(adminId, targetUser?.id ?? null, targetUser?.email ?? null, action, detail)
}

// Sinh mật khẩu tạm an toàn bằng crypto.randomBytes (loại bỏ các ký tự dễ nhìn nhầm như 0/O, 1/l/I)
function generateTempPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = crypto.randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length]
  }
  return out
}

// Truy vấn thông tin chi tiết 1 user (không lấy password_hash) kèm các số liệu thống kê đếm ví, giao dịch, ngân sách, danh mục tự tạo
async function getAdminUserRow(userId) {
  return await db
    .prepare(
      `SELECT
        u.id,
        u.full_name,
        u.email,
        u.avatar,
        u.role,
        u.status,
        u.currency,
        u.created_at,
        u.last_login_at,
        (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id) AS wallet_count,
        (SELECT COUNT(*) FROM transactions t WHERE t.user_id = u.id) AS transaction_count,
        (SELECT COUNT(*) FROM budgets b WHERE b.user_id = u.id) AS budget_count,
        (SELECT COUNT(*) FROM categories c WHERE c.user_id = u.id AND c.is_default = 0) AS custom_category_count,
        (SELECT MAX(t.transaction_date) FROM transactions t WHERE t.user_id = u.id) AS last_transaction_date
       FROM users u
       WHERE u.id = ?`
    )
    .get(userId)
}

// === 4. Route API quản trị ===
// 1. Tổng quan hệ thống (GET /api/admin/overview)
router.get('/overview', async (req, res, next) => {
  try {
    // Bước 1 & 2: Chạy song song 6 truy vấn thống kê toàn hệ thống bằng Promise.all để giảm độ trễ mạng trên Turso Cloud
    const [
      userStats,
      walletsRow,
      txRow,
      budgetsRow,
      feedbackStats,
      announcementsRow,
    ] = await Promise.all([
      db
        .prepare(
          `SELECT
            COUNT(*) AS totalUsers,
            SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS activeUsers,
            SUM(CASE WHEN status = 'locked' THEN 1 ELSE 0 END) AS lockedUsers,
            SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS adminUsers,
            SUM(CASE WHEN datetime(created_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS newUsers7d,
            SUM(CASE WHEN datetime(created_at) >= datetime('now', '-30 days') THEN 1 ELSE 0 END) AS newUsers30d,
            SUM(CASE WHEN last_login_at IS NOT NULL AND datetime(last_login_at) >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS activeLast7d
           FROM users`
        )
        .get(),
      db.prepare('SELECT COUNT(*) AS count FROM wallets').get(),
      db.prepare('SELECT COUNT(*) AS count FROM transactions').get(),
      db.prepare('SELECT COUNT(*) AS count FROM budgets').get(),
      db
        .prepare(
          `SELECT
            COUNT(*) AS totalFeedbacks,
            SUM(CASE WHEN status = 'unread' THEN 1 ELSE 0 END) AS unreadFeedbacks,
            AVG(rating) AS avgRating
           FROM feedbacks`
        )
        .get(),
      db.prepare('SELECT COUNT(*) AS count FROM announcements').get(),
    ])
    const totalWallets = walletsRow?.count || 0
    const totalTransactions = txRow?.count || 0
    const totalBudgets = budgetsRow?.count || 0
    const totalAnnouncements = announcementsRow?.count || 0

    // Bước 3: Ép kiểu Number an toàn (phòng SUM trả về null khi bảng rỗng) rồi trả JSON cho dashboard Admin
    res.json({
      success: true,
      data: {
        totalUsers: Number(userStats.totalUsers || 0),
        activeUsers: Number(userStats.activeUsers || 0),
        lockedUsers: Number(userStats.lockedUsers || 0),
        adminUsers: Number(userStats.adminUsers || 0),
        newUsers7d: Number(userStats.newUsers7d || 0),
        newUsers30d: Number(userStats.newUsers30d || 0),
        activeLast7d: Number(userStats.activeLast7d || 0),
        totalWallets: Number(totalWallets || 0),
        totalTransactions: Number(totalTransactions || 0),
        totalBudgets: Number(totalBudgets || 0),
        totalFeedbacks: Number(feedbackStats?.totalFeedbacks || 0),
        unreadFeedbacks: Number(feedbackStats?.unreadFeedbacks || 0),
        avgRating: feedbackStats?.avgRating ? Math.round(Number(feedbackStats.avgRating) * 10) / 10 : 0,
        totalAnnouncements: Number(totalAnnouncements || 0),
      },
    })
  } catch (err) {
    next(err)
  }
})

// 2. Danh sách tài khoản có tìm kiếm, lọc, sắp xếp & phân trang (GET /api/admin/users)
router.get('/users', async (req, res, next) => {
  try {
    // Bước 1: Đọc & chuẩn hóa tham số query string (search, role, status, sort, page, limit tối đa 100 bản ghi/trang)
    const search = String(req.query.search || '').trim().toLowerCase()
    const role = String(req.query.role || '').trim()
    const status = String(req.query.status || '').trim()
    const sort = String(req.query.sort || 'newest').trim()
    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 15))
    const offset = (page - 1) * limit

    // Bước 2: Xây dựng động mệnh đề WHERE và mảng tham số bind (chống SQL injection)
    const conditions = []
    const params = []

    if (search) {
      // Tìm kiếm mờ không phân biệt hoa thường trên cả họ tên và email
      conditions.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ?)')
      const pattern = `%${search}%`
      params.push(pattern, pattern)
    }

    if (role === 'admin' || role === 'user') {
      conditions.push('u.role = ?')
      params.push(role)
    }

    if (status === 'active' || status === 'locked') {
      conditions.push('u.status = ?')
      params.push(status)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    // Bước 3: Ánh xạ khóa sắp xếp sang biểu thức ORDER BY trong whitelist an toàn (không nội suy trực tiếp input user)
    const sortMap = {
      newest: 'u.created_at DESC, u.id DESC',
      oldest: 'u.created_at ASC, u.id ASC',
      last_login: 'COALESCE(u.last_login_at, "") DESC, u.id DESC',
      most_active: 'transaction_count DESC, u.id DESC',
    }
    const orderBy = sortMap[sort] || sortMap.newest

    // Bước 4: Đếm tổng số tài khoản khớp bộ lọc để tính tổng số trang (totalPages)
    const total = (
      await db
        .prepare(`SELECT COUNT(*) AS count FROM users u ${whereClause}`)
        .get(...params)
    ).count

    // Bước 5: Truy vấn danh sách user theo trang kèm số lượng ví, giao dịch, ngân sách của từng tài khoản
    const users = await db
      .prepare(
        `SELECT
          u.id,
          u.full_name,
          u.email,
          u.avatar,
          u.role,
          u.status,
          u.currency,
          u.created_at,
          u.last_login_at,
          (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id) AS wallet_count,
          (SELECT COUNT(*) FROM transactions t WHERE t.user_id = u.id) AS transaction_count,
          (SELECT COUNT(*) FROM budgets b WHERE b.user_id = u.id) AS budget_count
         FROM users u
         ${whereClause}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)

    // Bước 6: Trả danh sách user và metadata phân trang (page, limit, total, totalPages)
    res.json({
      success: true,
      data: {
        users,
        pagination: {
          page,
          limit,
          total: Number(total || 0),
          totalPages: Math.max(1, Math.ceil(Number(total || 0) / limit)),
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

// 3. Chi tiết 1 tài khoản + 10 nhật ký tác động gần nhất (GET /api/admin/users/:id)
router.get('/users/:id', async (req, res, next) => {
  try {
    // Bước 1: Kiểm tra ID trên URL phải là số nguyên dương
    const targetId = Number(req.params.id)
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ' })
    }

    // Bước 2: Lấy hồ sơ user kèm các chỉ số thống kê qua hàm getAdminUserRow
    const user = await getAdminUserRow(targetId)
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 3: Lấy 10 hành động quản trị gần nhất đã tác động lên user này (JOIN với bảng users để lấy tên Admin thực hiện)
    const recentLogs = await db
      .prepare(
        `SELECT l.id, l.action, l.detail, l.created_at, a.full_name AS admin_name, a.email AS admin_email
         FROM admin_audit_logs l
         LEFT JOIN users a ON a.id = l.admin_id
         WHERE l.target_user_id = ?
         ORDER BY l.id DESC
         LIMIT 10`
      )
      .all(targetId)

    // Bước 4: Trả về thông tin chi tiết user và mảng recentLogs
    res.json({
      success: true,
      data: {
        user,
        recentLogs,
      },
    })
  } catch (err) {
    next(err)
  }
})

// 4. Thay đổi vai trò admin <-> user (PATCH /api/admin/users/:id/role)
router.patch('/users/:id/role', validate(updateRoleSchema), async (req, res, next) => {
  try {
    // Bước 1: Lấy thông tin tài khoản mục tiêu từ bảng users
    const targetId = Number(req.params.id)
    const { role } = req.body

    const target = await db
      .prepare('SELECT id, email, role, status FROM users WHERE id = ?')
      .get(targetId)
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Chặn Admin tự hạ quyền của chính mình để tránh mất quyền kiểm soát đột ngột
    if (target.id === req.user.id && role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự hạ quyền Admin của chính mình',
      })
    }

    // Bước 3: Nếu hạ quyền một Admin -> kiểm tra phải còn ít nhất 1 Admin active khác trong hệ thống
    if (target.role === 'admin' && role === 'user') {
      const remainingAdmins = (
        await db
          .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND status = 'active' AND id != ?")
          .get(targetId)
      ).count
      if (remainingAdmins === 0) {
        return res.status(400).json({
          success: false,
          message: 'Hệ thống phải có ít nhất 1 tài khoản Admin đang hoạt động',
        })
      }
    }

    // Bước 4: Cập nhật role và ghi audit log trong cùng 1 transaction để đảm bảo log luôn khớp với thay đổi DB
    await runTransaction(async () => {
      await db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId)
      await logAdminAction(
        req.user.id,
        target,
        'change_role',
        `${target.role} → ${role}`
      )
    })
    authMiddleware.invalidateCache(targetId)

    // Bước 5: Trả về thông báo và dữ liệu mới nhất của tài khoản vừa cập nhật
    res.json({
      success: true,
      message: role === 'admin' ? 'Đã cấp quyền Admin' : 'Đã chuyển về quyền User',
      data: await getAdminUserRow(targetId),
    })
  } catch (err) {
    next(err)
  }
})

// 5. Khóa / Mở khóa tài khoản (PATCH /api/admin/users/:id/status)
router.patch('/users/:id/status', validate(updateStatusSchema), async (req, res, next) => {
  try {
    // Bước 1: Tìm tài khoản mục tiêu trong bảng users
    const targetId = Number(req.params.id)
    const { status } = req.body

    const target = await db
      .prepare('SELECT id, email, role, status FROM users WHERE id = ?')
      .get(targetId)
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Ngăn Admin tự khóa tài khoản của chính mình
    if (target.id === req.user.id && status === 'locked') {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự khóa tài khoản của chính mình',
      })
    }

    // Bước 3: Nếu khóa 1 Admin -> đảm bảo hệ thống vẫn còn ít nhất 1 Admin active khác
    if (target.role === 'admin' && status === 'locked') {
      const remainingAdmins = (
        await db
          .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND status = 'active' AND id != ?")
          .get(targetId)
      ).count
      if (remainingAdmins === 0) {
        return res.status(400).json({
          success: false,
          message: 'Không thể khóa tài khoản Admin duy nhất còn hoạt động',
        })
      }
    }

    // Bước 4: Cập nhật trạng thái và ghi audit log trong cùng 1 transaction
    await runTransaction(async () => {
      if (status === 'locked') {
        // Khi khóa đồng thời tăng token_version để vô hiệu hóa ngay mọi JWT đang đăng nhập trên thiết bị user
        await db
          .prepare('UPDATE users SET status = ?, token_version = token_version + 1 WHERE id = ?')
          .run(status, targetId)
      } else {
        await db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId)
      }
      await logAdminAction(
        req.user.id,
        target,
        status === 'locked' ? 'lock_user' : 'unlock_user',
        status === 'locked' ? 'Đã khóa và thu hồi phiên đăng nhập' : 'Đã mở khóa tài khoản'
      )
    })
    authMiddleware.invalidateCache(targetId)

    // Bước 5: Trả về kết quả kèm dữ liệu user đã cập nhật
    res.json({
      success: true,
      message: status === 'locked' ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản',
      data: await getAdminUserRow(targetId),
    })
  } catch (err) {
    next(err)
  }
})

// 6. Buộc đăng xuất tất cả thiết bị của 1 user (POST /api/admin/users/:id/force-logout)
router.post('/users/:id/force-logout', async (req, res, next) => {
  try {
    // Bước 1: Kiểm tra tài khoản mục tiêu tồn tại
    const targetId = Number(req.params.id)
    const target = await db.prepare('SELECT id, email FROM users WHERE id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Chặn Admin tự ép đăng xuất chính mình từ trang quản trị (nên dùng /api/auth/logout-all trong Cài đặt)
    if (target.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Hãy dùng mục Cài đặt để đăng xuất thiết bị của chính bạn',
      })
    }

    // Bước 3: Tăng token_version thêm 1 (làm hỏng toàn bộ JWT cũ) và ghi audit log trong 1 transaction
    await runTransaction(async () => {
      await db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(targetId)
      await logAdminAction(req.user.id, target, 'force_logout', 'Thu hồi toàn bộ phiên đăng nhập')
    })
    authMiddleware.invalidateCache(targetId)

    res.json({
      success: true,
      message: `Đã đăng xuất toàn bộ thiết bị của ${target.email}`,
    })
  } catch (err) {
    next(err)
  }
})

// 7. Đặt lại mật khẩu cho user (POST /api/admin/users/:id/reset-password)
router.post('/users/:id/reset-password', validate(adminResetPasswordSchema), async (req, res, next) => {
  try {
    // Bước 1: Kiểm tra tài khoản mục tiêu có tồn tại trong DB
    const targetId = Number(req.params.id)
    const target = await db.prepare('SELECT id, email FROM users WHERE id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Không cho Admin dùng endpoint này cho chính mình
    if (target.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Hãy dùng mục Đổi mật khẩu trong Cài đặt cho tài khoản của bạn',
      })
    }

    // Bước 3: Lấy mật khẩu Admin nhập tay hoặc tự sinh ngẫu nhiên 10 ký tự, rồi băm bằng bcrypt (10 vòng salt)
    const tempPassword = req.body.new_password || generateTempPassword(10)
    const hash = bcrypt.hashSync(tempPassword, 10)

    // Bước 4: Cập nhật password_hash, tăng token_version để đá mọi phiên cũ và ghi nhật ký trong 1 transaction
    await runTransaction(async () => {
      await db
        .prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
        .run(hash, targetId)
      await logAdminAction(req.user.id, target, 'reset_password', 'Đặt lại mật khẩu và thu hồi phiên cũ')
    })
    authMiddleware.invalidateCache(targetId)

    // Bước 5: Trả mật khẩu tạm 1 lần duy nhất cho Admin gửi lại cho người dùng
    res.json({
      success: true,
      message: 'Đã đặt lại mật khẩu thành công',
      data: { temporary_password: tempPassword },
    })
  } catch (err) {
    next(err)
  }
})

// 8. Xóa vĩnh viễn tài khoản người dùng (DELETE /api/admin/users/:id)
router.delete('/users/:id', async (req, res, next) => {
  try {
    // Bước 1: Kiểm tra tài khoản mục tiêu tồn tại
    const targetId = Number(req.params.id)
    const target = await db.prepare('SELECT id, email, role FROM users WHERE id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' })
    }

    // Bước 2: Ngăn Admin tự xóa tài khoản của chính mình ở khu vực quản trị
    if (target.id === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự xóa tài khoản của chính mình tại đây',
      })
    }

    // Bước 3: Chặn xóa trực tiếp tài khoản Admin — bắt buộc phải hạ xuống quyền User trước để tránh thao tác nhầm
    if (target.role === 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Cần hạ quyền Admin xuống User trước khi xóa tài khoản này',
      })
    }

    // Bước 4: Thực hiện xóa nguyên tử trong 1 transaction:
    // - Ghi audit log trước khi xóa
    // - Xóa bảng transactions trước vì wallets có khóa ngoại ON DELETE RESTRICT từ transactions
    // - Xóa dòng user (SQLite tự ON DELETE CASCADE xóa tiếp wallets, categories riêng, budgets, OTPs)
    await runTransaction(async () => {
      await logAdminAction(req.user.id, target, 'delete_user', `Xóa vĩnh viễn tài khoản ${target.email}`)
      await db.prepare('DELETE FROM transactions WHERE user_id = ?').run(targetId)
      await db.prepare('DELETE FROM users WHERE id = ?').run(targetId)
    })
    authMiddleware.invalidateCache(targetId)

    res.json({
      success: true,
      message: `Đã xóa vĩnh viễn tài khoản ${target.email}`,
    })
  } catch (err) {
    next(err)
  }
})

// 9. Xem nhật ký thao tác quản trị (GET /api/admin/audit-logs)
router.get('/audit-logs', async (req, res, next) => {
  try {
    // Bước 1: Lấy giới hạn số dòng cần hiển thị (mặc định 40, tối thiểu 1, tối đa 100)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40))
    // Bước 2: Truy vấn bảng admin_audit_logs mới nhất trước, LEFT JOIN bảng users để hiển thị tên & email Admin thao tác
    const logs = await db
      .prepare(
        `SELECT
          l.id,
          l.action,
          l.target_email,
          l.detail,
          l.created_at,
          a.full_name AS admin_name,
          a.email AS admin_email
         FROM admin_audit_logs l
         LEFT JOIN users a ON a.id = l.admin_id
         ORDER BY l.id DESC
         LIMIT ?`
      )
      .all(limit)

    // Bước 3: Trả danh sách nhật ký về giao diện quản trị
    res.json({ success: true, data: logs })
  } catch (err) {
    next(err)
  }
})

// ============================================================================
// 10. QUẢN LÝ GÓP Ý & ĐÁNH GIÁ 1-5 SAO (/api/admin/feedbacks)
// ============================================================================
const updateFeedbackSchema = z.object({
  status: z.enum(['unread', 'read']).optional(),
  admin_reply: z.string().trim().max(1000, 'Phản hồi tối đa 1000 ký tự').optional(),
})

// Lấy danh sách góp ý/đánh giá kèm thống kê điểm sao trung bình và phân bổ 1-5 sao
router.get('/feedbacks', async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim()
    const rating = parseInt(req.query.rating, 10)
    const conditions = []
    const params = []

    if (status === 'unread' || status === 'read') {
      conditions.push('f.status = ?')
      params.push(status)
    }
    if (rating >= 1 && rating <= 5) {
      conditions.push('f.rating = ?')
      params.push(rating)
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const feedbacks = await db
      .prepare(
        `SELECT
           f.id,
           f.user_id,
           f.rating,
           f.category,
           f.content,
           f.status,
           f.admin_reply,
           f.created_at,
           u.full_name AS user_name,
           u.email AS user_email,
           u.avatar AS user_avatar
         FROM feedbacks f
         LEFT JOIN users u ON u.id = f.user_id
         ${whereSql}
         ORDER BY CASE WHEN f.status = 'unread' THEN 0 ELSE 1 END ASC, f.id DESC
         LIMIT 100`
      )
      .all(...params)

    const statsRow = await db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'unread' THEN 1 ELSE 0 END) AS unread,
           AVG(rating) AS avgRating,
           SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) AS r5,
           SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) AS r4,
           SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) AS r3,
           SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) AS r2,
           SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) AS r1
         FROM feedbacks`
      )
      .get()

    res.json({
      success: true,
      data: {
        feedbacks,
        stats: {
          total: Number(statsRow?.total || 0),
          unread: Number(statsRow?.unread || 0),
          avgRating: statsRow?.avgRating ? Math.round(Number(statsRow.avgRating) * 10) / 10 : 0,
          distribution: {
            5: Number(statsRow?.r5 || 0),
            4: Number(statsRow?.r4 || 0),
            3: Number(statsRow?.r3 || 0),
            2: Number(statsRow?.r2 || 0),
            1: Number(statsRow?.r1 || 0),
          },
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

// Đánh dấu tất cả góp ý là đã xem (đặt trước /:id)
router.post('/feedbacks/mark-all-read', async (req, res, next) => {
  try {
    await db.prepare("UPDATE feedbacks SET status = 'read' WHERE status = 'unread'").run()
    res.json({ success: true, message: 'Đã đánh dấu xem tất cả góp ý' })
  } catch (err) {
    next(err)
  }
})

// Đánh dấu đã xem hoặc gửi phản hồi tới 1 góp ý cụ thể
router.patch('/feedbacks/:id', validate(updateFeedbackSchema), async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const row = await db
      .prepare(
        `SELECT f.*, u.email AS user_email
         FROM feedbacks f
         LEFT JOIN users u ON u.id = f.user_id
         WHERE f.id = ?`
      )
      .get(id)

    if (!row) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy góp ý' })
    }

    const nextStatus = req.body.status || 'read'
    const nextReply = req.body.admin_reply !== undefined ? req.body.admin_reply : row.admin_reply

    await runTransaction(async () => {
      await db
        .prepare('UPDATE feedbacks SET status = ?, admin_reply = ? WHERE id = ?')
        .run(nextStatus, nextReply, id)
      if (req.body.admin_reply !== undefined && req.body.admin_reply.trim()) {
        await logAdminAction(
          req.user.id,
          { id: row.user_id, email: row.user_email },
          'reply_feedback',
          `Phản hồi đánh giá ${row.rating}★`
        )
      }
    })

    const updated = await db.prepare('SELECT * FROM feedbacks WHERE id = ?').get(id)
    res.json({
      success: true,
      message: req.body.admin_reply !== undefined ? 'Đã gửi phản hồi góp ý' : 'Đã cập nhật trạng thái góp ý',
      data: updated,
    })
  } catch (err) {
    next(err)
  }
})

// Xóa góp ý
router.delete('/feedbacks/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const row = await db.prepare('SELECT id FROM feedbacks WHERE id = ?').get(id)
    if (!row) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy góp ý' })
    }
    await db.prepare('DELETE FROM feedbacks WHERE id = ?').run(id)
    res.json({ success: true, message: 'Đã xóa góp ý' })
  } catch (err) {
    next(err)
  }
})

// ============================================================================
// 11. BẢNG XẾP HẠNG (RANK) USER DÙNG WEB NHIỀU NHẤT (/api/admin/rankings)
// ============================================================================
function getRankTier(score, txCount) {
  if (score >= 300 || txCount >= 25) return { key: 'diamond', label: 'Kim Cương' }
  if (score >= 150 || txCount >= 12) return { key: 'gold', label: 'Vàng' }
  if (score >= 70 || txCount >= 5) return { key: 'silver', label: 'Bạc' }
  if (score >= 20 || txCount >= 1) return { key: 'bronze', label: 'Đồng' }
  return { key: 'starter', label: 'Tân thủ' }
}

router.get('/rankings', async (req, res, next) => {
  try {
    // Tổng hợp tần suất sử dụng thực tế của từng tài khoản trên toàn hệ thống
    const rows = await db
      .prepare(
        `SELECT
           u.id,
           u.full_name,
           u.email,
           u.avatar,
           u.role,
           u.status,
           u.created_at,
           u.last_login_at,
           (SELECT COUNT(*) FROM transactions t WHERE t.user_id = u.id) AS transaction_count,
           (SELECT COUNT(*) FROM transactions t WHERE t.user_id = u.id AND date(t.transaction_date) >= date('now', '-30 days')) AS tx_30d_count,
           (SELECT COUNT(DISTINCT t.transaction_date) FROM transactions t WHERE t.user_id = u.id) AS active_days,
           (SELECT COUNT(*) FROM budgets b WHERE b.user_id = u.id) AS budget_count,
           (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id) AS wallet_count,
           (SELECT COUNT(*) FROM feedbacks f WHERE f.user_id = u.id) AS feedback_count
         FROM users u`
      )
      .all()

    // Tính điểm hoạt động minh bạch: ưu tiên số giao dịch, số ngày ghi chép đều đặn, ngân sách và ví
    const ranked = rows
      .map((u) => {
        const txCount = Number(u.transaction_count || 0)
        const tx30d = Number(u.tx_30d_count || 0)
        const activeDays = Number(u.active_days || 0)
        const budgetCount = Number(u.budget_count || 0)
        const walletCount = Number(u.wallet_count || 0)
        const activityScore = txCount * 10 + activeDays * 15 + budgetCount * 12 + walletCount * 5
        const tier = getRankTier(activityScore, txCount)

        return {
          ...u,
          transaction_count: txCount,
          tx_30d_count: tx30d,
          active_days: activeDays,
          budget_count: budgetCount,
          wallet_count: walletCount,
          activity_score: activityScore,
          rank_tier: tier.key,
          rank_label: tier.label,
        }
      })
      .sort((a, b) => {
        if (b.activity_score !== a.activity_score) return b.activity_score - a.activity_score
        if (b.transaction_count !== a.transaction_count) return b.transaction_count - a.transaction_count
        return a.id - b.id
      })
      .map((u, idx) => ({ ...u, rank: idx + 1 }))

    res.json({ success: true, data: ranked })
  } catch (err) {
    next(err)
  }
})

// ============================================================================
// 12. QUẢN LÝ THÔNG BÁO CẬP NHẬT / TÍNH NĂNG MỚI (/api/admin/announcements)
// ============================================================================
const createAnnouncementSchema = z.object({
  title: z
    .string({ message: 'Vui lòng nhập tiêu đề thông báo' })
    .trim()
    .min(3, 'Tiêu đề tối thiểu 3 ký tự')
    .max(120, 'Tiêu đề tối đa 120 ký tự'),
  content: z
    .string({ message: 'Vui lòng nhập nội dung thông báo' })
    .trim()
    .min(5, 'Nội dung tối thiểu 5 ký tự')
    .max(2000, 'Nội dung tối đa 2000 ký tự'),
  type: z.enum(['feature', 'update', 'notice']).optional().default('feature'),
  version: z.string().trim().max(30, 'Phiên bản tối đa 30 ký tự').optional().default(''),
})

// Danh sách thông báo đã đăng kèm số lượt người dùng đã đọc
router.get('/announcements', async (req, res, next) => {
  try {
    const totalUsers = (await db.prepare('SELECT COUNT(*) AS count FROM users').get()).count
    const items = await db
      .prepare(
        `SELECT
           a.id,
           a.title,
           a.content,
           a.type,
           a.version,
           a.created_at,
           u.full_name AS author_name,
           (SELECT COUNT(*) FROM announcement_reads r WHERE r.announcement_id = a.id) AS read_count
         FROM announcements a
         LEFT JOIN users u ON u.id = a.admin_id
         ORDER BY a.id DESC
         LIMIT 50`
      )
      .all()

    res.json({
      success: true,
      data: {
        announcements: items.map((item) => ({
          ...item,
          read_count: Number(item.read_count || 0),
        })),
        totalUsers: Number(totalUsers || 0),
      },
    })
  } catch (err) {
    next(err)
  }
})

// Đăng thông báo cập nhật / tính năng mới cho toàn bộ người dùng
router.post('/announcements', validate(createAnnouncementSchema), async (req, res, next) => {
  try {
    const { title, content, type, version } = req.body

    const createdId = await runTransaction(async () => {
      const insertRes = await db
        .prepare(
          `INSERT INTO announcements (admin_id, title, content, type, version)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(req.user.id, title, content, type, version)

      await logAdminAction(
        req.user.id,
        { id: null, email: 'Tất cả người dùng' },
        'publish_announcement',
        `Đăng thông báo: ${title}`
      )
      return insertRes.lastInsertRowid
    })

    const created = await db.prepare('SELECT * FROM announcements WHERE id = ?').get(createdId)
    res.status(201).json({
      success: true,
      message: 'Đã đăng thông báo tới tất cả người dùng',
      data: created,
    })
  } catch (err) {
    next(err)
  }
})

// Xóa thông báo
router.delete('/announcements/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const row = await db.prepare('SELECT id, title FROM announcements WHERE id = ?').get(id)
    if (!row) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông báo' })
    }

    await runTransaction(async () => {
      await db.prepare('DELETE FROM announcements WHERE id = ?').run(id)
      await logAdminAction(
        req.user.id,
        { id: null, email: 'Tất cả người dùng' },
        'delete_announcement',
        `Xóa thông báo: ${row.title}`
      )
    })

    res.json({ success: true, message: 'Đã xóa thông báo' })
  } catch (err) {
    next(err)
  }
})

module.exports = router
