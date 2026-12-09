const express = require('express')
const { z } = require('zod')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
router.use(authMiddleware)

const createBudgetSchema = z.object({
  category_id: z.coerce.number().int().positive('Vui lòng chọn danh mục chi tiêu'),
  month: z.coerce.number().int().min(1).max(12, 'Tháng phải từ 1 đến 12'),
  year: z.coerce.number().int().min(2000).max(2100, 'Năm không hợp lệ'),
  amount_limit: z.coerce.number().int('Hạn mức phải là số nguyên').positive('Hạn mức phải lớn hơn 0'),
})

const updateBudgetSchema = z.object({
  amount_limit: z.coerce.number().int('Hạn mức phải là số nguyên').positive('Hạn mức phải lớn hơn 0'),
})

// Helper tính số ngày còn lại trong tháng được chọn
function getRemainingDays(month, year) {
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  const daysInMonth = new Date(year, month, 0).getDate()

  if (year < currentYear || (year === currentYear && month < currentMonth)) {
    return 0 // Tháng đã qua
  }
  if (year === currentYear && month === currentMonth) {
    return Math.max(1, daysInMonth - now.getDate() + 1) // Tính cả hôm nay
  }
  return daysInMonth // Tháng tương lai
}

// GET /api/budgets?month=&year=
router.get('/', (req, res, next) => {
  try {
    const now = new Date()
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1
    const year = parseInt(req.query.year, 10) || now.getFullYear()
    const ym = `${year}-${String(month).padStart(2, '0')}`
    const remainingDays = getRemainingDays(month, year)

    const rows = db
      .prepare(
        `SELECT
           b.id,
           b.category_id,
           b.month,
           b.year,
           b.amount_limit,
           c.name AS category_name,
           c.icon AS category_icon,
           c.color AS category_color,
           COALESCE(SUM(t.amount), 0) AS spent
         FROM budgets b
         JOIN categories c ON b.category_id = c.id
         LEFT JOIN transactions t
           ON t.category_id = b.category_id
           AND t.user_id = b.user_id
           AND t.type = 'expense'
           AND strftime('%Y-%m', t.transaction_date) = ?
         WHERE b.user_id = ? AND b.month = ? AND b.year = ?
         GROUP BY b.id
         ORDER BY (CAST(COALESCE(SUM(t.amount), 0) AS REAL) / b.amount_limit) DESC, b.id ASC`
      )
      .all(ym, req.user.id, month, year)

    const budgets = rows.map((row) => {
      const remaining = row.amount_limit - row.spent
      const percentage = Math.round((row.spent / row.amount_limit) * 1000) / 10
      const status = percentage >= 100 ? 'exceeded' : percentage >= 70 ? 'warning' : 'safe'
      const dailyAllowance =
        remainingDays > 0 && remaining > 0 ? Math.floor(remaining / remainingDays) : 0

      return {
        ...row,
        remaining,
        percentage,
        status,
        remainingDays,
        dailyAllowance,
      }
    })

    const totalLimit = budgets.reduce((sum, b) => sum + b.amount_limit, 0)
    const totalSpent = budgets.reduce((sum, b) => sum + b.spent, 0)

    res.json({
      success: true,
      data: {
        month,
        year,
        remainingDays,
        summary: {
          totalLimit,
          totalSpent,
          totalRemaining: totalLimit - totalSpent,
        },
        budgets,
      },
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/budgets - Tạo hạn mức ngân sách cho 1 danh mục chi tiêu
router.post('/', validate(createBudgetSchema), (req, res, next) => {
  try {
    const { category_id, month, year, amount_limit } = req.body

    const category = db
      .prepare("SELECT id FROM categories WHERE id = ? AND type = 'expense' AND (is_default = 1 OR user_id = ?)")
      .get(category_id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục chi tiêu không tồn tại' })
    }

    const existing = db
      .prepare('SELECT id FROM budgets WHERE user_id = ? AND category_id = ? AND month = ? AND year = ?')
      .get(req.user.id, category_id, month, year)

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Danh mục này đã được đặt ngân sách trong tháng đã chọn',
      })
    }

    const result = db
      .prepare(
        'INSERT INTO budgets (user_id, category_id, month, year, amount_limit) VALUES (?, ?, ?, ?, ?)'
      )
      .run(req.user.id, category_id, month, year, amount_limit)

    const budget = db.prepare('SELECT * FROM budgets WHERE id = ?').get(Number(result.lastInsertRowid))
    res.status(201).json({ success: true, data: budget })
  } catch (err) {
    next(err)
  }
})

// PUT /api/budgets/:id - Sửa hạn mức
router.put('/:id', validate(updateBudgetSchema), (req, res, next) => {
  try {
    const budget = db
      .prepare('SELECT * FROM budgets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!budget) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách' })
    }

    db.prepare('UPDATE budgets SET amount_limit = ? WHERE id = ? AND user_id = ?').run(
      req.body.amount_limit,
      budget.id,
      req.user.id
    )

    const updated = db.prepare('SELECT * FROM budgets WHERE id = ?').get(budget.id)
    res.json({ success: true, data: updated })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/budgets/:id - Xóa ngân sách
router.delete('/:id', (req, res, next) => {
  try {
    const budget = db
      .prepare('SELECT id FROM budgets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!budget) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ngân sách' })
    }

    db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(budget.id, req.user.id)
    res.json({ success: true, message: 'Đã xóa ngân sách thành công' })
  } catch (err) {
    next(err)
  }
})

module.exports = router