const express = require('express')
const db = require('../db')
const requireAuth = require('../middleware/auth')

const router = express.Router()

router.use(requireAuth) // áp dụng middleware cho TẤT CẢ route bên dưới trong file này

// Lấy danh sách chi tiêu của user đang đăng nhập
router.get('/', (req, res) => {
  const expenses = db.prepare('SELECT * FROM expenses WHERE user_id = ? ORDER BY date DESC').all(req.userId)
  res.json(expenses)
})

// Thêm chi tiêu mới
router.post('/', (req, res) => {
  const { amount, note, date, category_id } = req.body

  if (!amount || !date) {
    return res.status(400).json({ error: 'Thiếu amount hoặc date' })
  }

  const stmt = db.prepare(
    'INSERT INTO expenses (user_id, category_id, amount, note, date) VALUES (?, ?, ?, ?, ?)'
  )
  const result = stmt.run(req.userId, category_id || null, amount, note || '', date)
  res.status(201).json({ id: result.lastInsertRowid })
})

// Sửa chi tiêu
router.put('/:id', (req, res) => {
  const { amount, note, date, category_id } = req.body
  const stmt = db.prepare(
    'UPDATE expenses SET amount = ?, note = ?, date = ?, category_id = ? WHERE id = ? AND user_id = ?'
  )
  stmt.run(amount, note, date, category_id, req.params.id, req.userId)
  res.json({ message: 'Đã cập nhật' })
})

// Xóa chi tiêu
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM expenses WHERE id = ? AND user_id = ?').run(req.params.id, req.userId)
  res.json({ message: 'Đã xóa' })
})

module.exports = router