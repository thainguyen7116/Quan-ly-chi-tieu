function errorHandler(err, req, res, next) {
  console.error('[SERVER ERROR]:', err)
  const status = err.status || 500
  res.status(status).json({
    success: false,
    message: err.message || 'Đã có lỗi xảy ra phía máy chủ',
  })
}

module.exports = errorHandler
