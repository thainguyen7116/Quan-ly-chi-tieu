const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body)
  if (!result.success) {
    const firstError = result.error.issues[0]?.message || 'Dữ liệu không hợp lệ'
    return res.status(400).json({
      success: false,
      message: firstError,
      errors: result.error.issues,
    })
  }
  req.body = result.data // Dùng dữ liệu đã được làm sạch/ép kiểu
  next()
}

module.exports = validate