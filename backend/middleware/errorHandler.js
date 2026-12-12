/**
 * MIDDLEWARE XỬ LÝ LỖI TẬP TRUNG (Express Error Handler)
 * ------------------------------------------------------------
 * Bất kỳ route nào gọi `next(err)` đều chảy về đây để log lỗi trên server
 * và trả về JSON có cấu trúc thống nhất `{ success: false, message }` cho frontend.
 */
// === Express Error-Handling Middleware (bắt buộc đủ 4 tham số err, req, res, next để Express nhận diện) ===
function errorHandler(err, req, res, next) {
  // Ghi chi tiết lỗi (bao gồm stack trace) ra console server để phục vụ gỡ lỗi
  console.error('[SERVER ERROR]:', err)
  // Ưu tiên HTTP status code gắn sẵn trên object lỗi (VD: 400, 502, 503), mặc định là 500 Internal Server Error
  const status = err.status || 500
  // Trả phản hồi JSON theo chuẩn thống nhất cho frontend hiển thị thông báo
  res.status(status).json({
    success: false,
    message: err.message || 'Đã có lỗi xảy ra phía máy chủ',
  })
}

module.exports = errorHandler
