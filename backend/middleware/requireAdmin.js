/**
 * MIDDLEWARE PHÂN QUYỀN QUẢN TRỊ (RBAC)
 * ------------------------------------------------------------
 * Luôn chạy SAU `authMiddleware`.
 * Kiểm tra `req.user.role === 'admin'`; nếu user thường gọi vào `/api/admin/*`
 * sẽ lập tức bị chặn với mã 403 Forbidden.
 */
// === Middleware kiểm tra quyền quản trị viên ===
function requireAdmin(req, res, next) {
  // Kiểm tra người dùng đã được authMiddleware gắn vào req.user và có đúng vai trò 'admin' hay không
  if (!req.user || req.user.role !== 'admin') {
    // Trả mã 403 Forbidden nếu tài khoản không có quyền quản trị
    return res.status(403).json({
      success: false,
      message: 'Bạn không có quyền truy cập khu vực quản trị',
    })
  }
  // Đủ quyền Admin -> cho phép đi tiếp vào route xử lý quản trị
  next()
}

module.exports = requireAdmin
