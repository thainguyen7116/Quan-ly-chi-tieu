const jwt = require('jsonwebtoken')

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization // dạng: "Bearer eyJhbG..."

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Chưa đăng nhập' })
  }

  const token = authHeader.split(' ')[1] // lấy phần sau chữ "Bearer "

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    req.userId = decoded.userId // gắn userId vào request, để route sau dùng
    next() // cho phép đi tiếp vào route thật
  } catch (err) {
    res.status(401).json({ error: 'Token không hợp lệ hoặc đã hết hạn' })
  }
}

module.exports = requireAuth