const express = require('express')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
router.use(authMiddleware)

const transactionSchema = z.object({
  wallet_id: z.coerce.number().int().positive('Vui lòng chọn ví'),
  category_id: z.coerce.number().int().positive('Vui lòng chọn danh mục'),
  type: z.enum(['income', 'expense'], { message: 'Loại giao dịch phải là income hoặc expense' }),
  amount: z.coerce.number().int('Số tiền phải là số nguyên').positive('Số tiền phải lớn hơn 0'),
  note: z.string().trim().max(255, 'Ghi chú tối đa 255 ký tự').optional().default(''),
  transaction_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày giao dịch phải theo định dạng YYYY-MM-DD'),
})

const getBalanceDelta = (type, amount) => (type === 'income' ? amount : -amount)

// GET /api/transactions - Lọc nâng cao + Tìm kiếm + Phân trang
router.get('/', (req, res, next) => {
  try {
    const {
      month,
      year,
      startDate,
      endDate,
      type,
      walletId,
      categoryId,
      search,
      page = 1,
      limit = 20,
    } = req.query

    const whereClauses = ['t.user_id = ?']
    const params = [req.user.id]

    // Ưu tiên lọc khoảng ngày nếu có, ngược lại lọc theo tháng/năm
    if (startDate || endDate) {
      if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        whereClauses.push('t.transaction_date >= ?')
        params.push(startDate)
      }
      if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        whereClauses.push('t.transaction_date <= ?')
        params.push(endDate)
      }
    } else if (month && year) {
      const monthStr = String(month).padStart(2, '0')
      whereClauses.push("strftime('%Y-%m', t.transaction_date) = ?")
      params.push(`${year}-${monthStr}`)
    }

    if (type === 'income' || type === 'expense' || type === 'transfer') {
      whereClauses.push('t.type = ?')
      params.push(type)
    }
    if (walletId) {
      whereClauses.push('(t.wallet_id = ? OR t.to_wallet_id = ?)')
      params.push(Number(walletId), Number(walletId))
    }
    if (categoryId) {
      whereClauses.push('t.category_id = ?')
      params.push(Number(categoryId))
    }
    if (search && search.trim()) {
      whereClauses.push("(t.note LIKE ? OR COALESCE(c.name, '') LIKE ?)")
      const keyword = `%${search.trim()}%`
      params.push(keyword, keyword)
    }

    const whereSQL = whereClauses.join(' AND ')

    // 1. Tính tổng số dòng & tổng Thu/Chi của tập đang lọc
    const summaryRow = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS totalIncome,
           COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS totalExpense
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE ${whereSQL}`
      )
      .get(...params)

    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20))
    const offset = (pageNum - 1) * limitNum
    const totalPages = Math.max(1, Math.ceil(summaryRow.total / limitNum))

    // 2. Lấy danh sách giao dịch theo trang
    const transactions = db
      .prepare(
        `SELECT t.*,
                w.name AS wallet_name, w.type AS wallet_type, w.color AS wallet_color,
                w2.name AS to_wallet_name,
                c.name AS category_name, c.icon AS category_icon, c.color AS category_color
         FROM transactions t
         JOIN wallets w ON t.wallet_id = w.id
         LEFT JOIN wallets w2 ON t.to_wallet_id = w2.id
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE ${whereSQL}
         ORDER BY t.transaction_date DESC, t.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitNum, offset)

    res.json({
      success: true,
      data: {
        transactions,
        summary: {
          totalIncome: summaryRow.totalIncome,
          totalExpense: summaryRow.totalExpense,
        },
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: summaryRow.total,
          totalPages,
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/transactions
router.post('/', validate(transactionSchema), (req, res, next) => {
  try {
    const { wallet_id, category_id, type, amount, note, transaction_date } = req.body

    const wallet = db
      .prepare('SELECT id FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(wallet_id, req.user.id)
    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Ví không tồn tại' })
    }

    const category = db
      .prepare('SELECT id, type FROM categories WHERE id = ? AND (is_default = 1 OR user_id = ?)')
      .get(category_id, req.user.id)
    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục không tồn tại' })
    }
    if (category.type !== type) {
      return res.status(400).json({ success: false, message: 'Danh mục không khớp với loại giao dịch' })
    }

    const newTx = runTransaction(() => {
      const result = db
        .prepare(
          `INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, note, transaction_date)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(req.user.id, wallet_id, category_id, type, amount, note, transaction_date)

      const delta = getBalanceDelta(type, amount)
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        delta,
        wallet_id,
        req.user.id
      )

      return db.prepare('SELECT * FROM transactions WHERE id = ?').get(Number(result.lastInsertRowid))
    })

    res.status(201).json({ success: true, data: newTx })
  } catch (err) {
    next(err)
  }
})

// PUT /api/transactions/:id
router.put('/:id', validate(transactionSchema), (req, res, next) => {
  try {
    const oldTx = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!oldTx) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' })
    }
    if (oldTx.type === 'transfer') {
      return res.status(400).json({ success: false, message: 'Không thể sửa giao dịch chuyển ví' })
    }

    const { wallet_id, category_id, type, amount, note, transaction_date } = req.body

    const wallet = db
      .prepare('SELECT id FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(wallet_id, req.user.id)
    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Ví không tồn tại' })
    }

    const category = db
      .prepare('SELECT id, type FROM categories WHERE id = ? AND (is_default = 1 OR user_id = ?)')
      .get(category_id, req.user.id)
    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục không tồn tại' })
    }
    if (category.type !== type) {
      return res.status(400).json({ success: false, message: 'Danh mục không khớp với loại giao dịch' })
    }

    const updatedTx = runTransaction(() => {
      const revertDelta = -getBalanceDelta(oldTx.type, oldTx.amount)
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        revertDelta,
        oldTx.wallet_id,
        req.user.id
      )

      db.prepare(
        `UPDATE transactions
         SET wallet_id = ?, category_id = ?, type = ?, amount = ?, note = ?, transaction_date = ?
         WHERE id = ? AND user_id = ?`
      ).run(wallet_id, category_id, type, amount, note, transaction_date, oldTx.id, req.user.id)

      const applyDelta = getBalanceDelta(type, amount)
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        applyDelta,
        wallet_id,
        req.user.id
      )

      return db.prepare('SELECT * FROM transactions WHERE id = ?').get(oldTx.id)
    })

    res.json({ success: true, data: updatedTx })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/transactions/:id
router.delete('/:id', (req, res, next) => {
  try {
    const oldTx = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!oldTx) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' })
    }
    if (oldTx.type === 'transfer') {
      if (!oldTx.to_wallet_id) {
        return res.status(400).json({
          success: false,
          message: 'Giao dịch chuyển ví cũ chưa lưu ví đích nên không thể hoàn tác tự động',
        })
      }

      runTransaction(() => {
        db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
          oldTx.amount,
          oldTx.wallet_id,
          req.user.id
        )
        db.prepare('UPDATE wallets SET balance = balance - ? WHERE id = ? AND user_id = ?').run(
          oldTx.amount,
          oldTx.to_wallet_id,
          req.user.id
        )
        db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(oldTx.id, req.user.id)
      })

      return res.json({ success: true, message: 'Đã xóa giao dịch chuyển ví và hoàn lại số dư cả 2 ví' })
    }

    runTransaction(() => {
      const revertDelta = -getBalanceDelta(oldTx.type, oldTx.amount)
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        revertDelta,
        oldTx.wallet_id,
        req.user.id
      )

      db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(oldTx.id, req.user.id)
    })

    res.json({ success: true, message: 'Đã xóa giao dịch và hoàn lại số dư ví' })
  } catch (err) {
    next(err)
  }
})

module.exports = router