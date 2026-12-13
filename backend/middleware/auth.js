/**
 * MIDDLEWARE XÁC THỰC NGƯỜI DÙNG (JWT)
 * ------------------------------------------------------------
 * Chặn mọi request gọi API cần đăng nhập:
 * 1. Đọc header `Authorization: Bearer <token>` do frontend gửi lên.
 * 2. Giải mã JWT bằng JWT_SECRET để lấy `id` và `tv` (token_version).
 * 3. Đối chiếu với DB:
 *    - Nếu `tv` không khớp `token_version` trong DB -> token cũ đã bị thu hồi
 *      (do đổi mật khẩu, đăng xuất tất cả thiết bị hoặc bị Admin khóa/ép đăng xuất) -> trả 401.
 *    - Nếu tài khoản đang bị khóa (`status = 'locked'`) -> chặn bằng 403.
 * 4. Gắn `req.user = { id, email, role }` để các route phía sau biết ai đang gọi API.
 */
// === 1. Nạp thư viện JWT và kết nối DB ===
const jwt = require('jsonwebtoken')
const { db } = require('../db')

// Bộ nhớ đệm ngắn (10 giây) cho trạng thái tài khoản nhằm giảm số vòng truy vấn Turso Cloud
// khi frontend gọi nhiều API song song; tự xóa tức thì khi đổi mật khẩu, khóa hoặc thu hồi phiên.
const AUTH_CACHE_TTL_MS = 10_000
const authUserCache = new Map()

function invalidateAuthCache(userId) {
  if (userId !== undefined && userId !== null) {
    authUserCache.delete(Number(userId))
  } else {
    authUserCache.clear()
  }
}

// === 2. Middleware kiểm tra xác thực JWT & trạng thái tài khoản ===
async function authMiddleware(req, res, next) {
  // Bước 1: Đọc header Authorization do frontend đính kèm trong mỗi request
  const authHeader = req.headers.authorization

  // Từ chối ngay bằng 401 nếu thiếu header hoặc không đúng chuẩn "Bearer <token>"
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tiếp tục' })
  }

  // Bước 2: Tách phần chuỗi JWT phía sau từ khóa "Bearer "
  const token = authHeader.split(' ')[1]

  let decoded
  try {
    // Bước 3: Xác minh chữ ký và hạn sử dụng của JWT bằng khóa bí mật JWT_SECRET
    decoded = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    // JWT sai chữ ký, bị sửa đổi hoặc đã hết hạn (TokenExpiredError / JsonWebTokenError) -> trả 401
    return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' })
  }

  try {
    // Bước 4: Đọc trạng thái user từ cache ngắn hạn (hoặc DB nếu quá hạn 10s / chưa có trong cache)
    const userId = Number(decoded.id)
    const cached = authUserCache.get(userId)
    let user
    if (cached && cached.expiresAt > Date.now()) {
      user = cached.user
    } else {
      user = await db
        .prepare('SELECT id, email, role, status, token_version FROM users WHERE id = ?')
        .get(userId)
      if (user) {
        if (authUserCache.size > 500) authUserCache.clear()
        authUserCache.set(userId, { user, expiresAt: Date.now() + AUTH_CACHE_TTL_MS })
      } else {
        authUserCache.delete(userId)
      }
    }

    // Bước 5: Kiểm tra tài khoản còn tồn tại và đối chiếu token_version (`tv` trong JWT vs `token_version` trong DB)
    // Giúp vô hiệu hóa ngay lập tức mọi phiên cũ sau khi đổi mật khẩu, logout-all hoặc bị Admin ép đăng xuất
    if (!user || (decoded.tv ?? 0) !== (user.token_version ?? 0)) {
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
      })
    }

    // Bước 6: Nếu tài khoản đã bị quản trị viên khóa thì chặn bằng mã 403 Forbidden
    if (user.status === 'locked') {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.',
      })
    }

    // Bước 7: Gắn thông tin người dùng đã xác thực (chỉ các trường an toàn) vào req.user cho các route sau dùng
    req.user = {
      id: user.id,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'user',
    }
    // Cho phép request đi tiếp sang middleware hoặc route handler tiếp theo
    next()
  } catch (err) {
    next(err)
  }
}

authMiddleware.invalidateCache = invalidateAuthCache

module.exports = authMiddleware
