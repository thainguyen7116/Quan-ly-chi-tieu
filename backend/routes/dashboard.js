const express = require('express')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')

const router = express.Router()
router.use(authMiddleware)

// GET /api/dashboard/summary?month=&year=
router.get('/summary', (req, res, next) => {
  try {
    const now = new Date()
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1
    const year = parseInt(req.query.year, 10) || now.getFullYear()
    const ym = `${year}-${String(month).padStart(2, '0')}`

    // 1. Tổng số dư toàn bộ ví
    const { totalBalance } = db
      .prepare('SELECT COALESCE(SUM(balance), 0) AS totalBalance FROM wallets WHERE user_id = ? AND is_archived = 0')
      .get(req.user.id)

    // 2. Tổng Thu & Chi trong tháng (không tính transfer)
    const { totalIncome, totalExpense } = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS totalIncome,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS totalExpense
         FROM transactions
         WHERE user_id = ? AND strftime('%Y-%m', transaction_date) = ?`
      )
      .get(req.user.id, ym)

    // 3. Cơ cấu chi tiêu theo danh mục (cho biểu đồ tròn)
    const rawCategories = db
      .prepare(
        `SELECT
           t.category_id,
           COALESCE(c.name, 'Khác') AS name,
           COALESCE(c.color, '#64748B') AS color,
           COALESCE(c.icon, 'tag') AS icon,
           SUM(t.amount) AS value
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE t.user_id = ? AND t.type = 'expense' AND strftime('%Y-%m', t.transaction_date) = ?
         GROUP BY t.category_id
         ORDER BY value DESC`
      )
      .all(req.user.id, ym)

    const expenseByCategory = rawCategories.map((item) => ({
      ...item,
      percentage: totalExpense > 0 ? Math.round((item.value / totalExpense) * 1000) / 10 : 0,
    }))

    // 4. 5 giao dịch gần nhất trong tháng
    const recentTransactions = db
      .prepare(
        `SELECT t.*,
                w.name AS wallet_name,
                c.name AS category_name, c.icon AS category_icon, c.color AS category_color
         FROM transactions t
         JOIN wallets w ON t.wallet_id = w.id
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE t.user_id = ? AND strftime('%Y-%m', t.transaction_date) = ?
         ORDER BY t.transaction_date DESC, t.id DESC
         LIMIT 5`
      )
      .all(req.user.id, ym)

    // 5. Top 3 ngân sách đang sử dụng nhiều nhất trong tháng
    const rawBudgets = db
      .prepare(
        `SELECT
           b.id,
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
         ORDER BY (CAST(COALESCE(SUM(t.amount), 0) AS REAL) / b.amount_limit) DESC
         LIMIT 3`
      )
      .all(ym, req.user.id, month, year)

    const topBudgets = rawBudgets.map((row) => {
      const percentage = Math.round((row.spent / row.amount_limit) * 1000) / 10
      const status = percentage >= 100 ? 'exceeded' : percentage >= 70 ? 'warning' : 'safe'
      return { ...row, percentage, status }
    })

    res.json({
      success: true,
      data: {
        month,
        year,
        kpi: { totalBalance, totalIncome, totalExpense },
        expenseByCategory,
        recentTransactions,
        topBudgets,
      },
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/dashboard/trends?months=6
router.get('/trends', (req, res, next) => {
  try {
    const monthsCount = Math.min(12, Math.max(1, parseInt(req.query.months, 10) || 6))
    const now = new Date()

    const monthKeys = []
    for (let i = monthsCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const y = d.getFullYear()
      const m = d.getMonth() + 1
      monthKeys.push({
        ym: `${y}-${String(m).padStart(2, '0')}`,
        label: `T${m}/${y}`,
      })
    }

    const startYm = monthKeys[0].ym
    const rows = db
      .prepare(
        `SELECT
           strftime('%Y-%m', transaction_date) AS ym,
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
         FROM transactions
         WHERE user_id = ? AND strftime('%Y-%m', transaction_date) >= ?
         GROUP BY ym
         ORDER BY ym ASC`
      )
      .all(req.user.id, startYm)

    const mapByYm = Object.fromEntries(rows.map((r) => [r.ym, r]))
    const trends = monthKeys.map((item) => ({
      month: item.label,
      ym: item.ym,
      income: mapByYm[item.ym]?.income || 0,
      expense: mapByYm[item.ym]?.expense || 0,
    }))

    res.json({ success: true, data: trends })
  } catch (err) {
    next(err)
  }
})

module.exports = router