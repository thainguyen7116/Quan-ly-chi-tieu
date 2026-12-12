/**
 * MIDDLEWARE KIỂM TRA DỮ LIỆU ĐẦU VÀO (Zod Validation)
 * ------------------------------------------------------------
 * Nhận vào một Zod schema, kiểm tra `req.body` trước khi vào route handler:
 * - Nếu sai định dạng/thiếu trường: trả về 400 cùng câu lỗi tiếng Việt đầu tiên.
 * - Nếu hợp lệ: ghi đè `req.body` bằng dữ liệu đã trim/ép kiểu sạch sẽ rồi gọi `next()`.
 */
// === Higher-order middleware: nhận một Zod schema và trả về Express middleware tương ứng ===
const validate = (schema) => (req, res, next) => {
  // Bước 1: Dùng safeParse kiểm tra req.body theo schema (không throw exception nếu lỗi)
  const result = schema.safeParse(req.body)
  // Bước 2: Nếu dữ liệu không hợp lệ -> lấy thông báo lỗi đầu tiên và trả JSON 400 kèm danh sách chi tiết issues
  if (!result.success) {
    const firstError = result.error.issues[0]?.message || 'Dữ liệu không hợp lệ'
    return res.status(400).json({
      success: false,
      message: firstError,
      errors: result.error.issues,
    })
  }
  // Bước 3: Ghi đè req.body bằng dữ liệu đã được Zod làm sạch (trim, lowercase, coerce kiểu số...) rồi đi tiếp
  req.body = result.data // Dùng dữ liệu đã được làm sạch/ép kiểu
  next()
}

module.exports = validate