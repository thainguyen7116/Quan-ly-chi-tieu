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

// Helper tính delta số dư ví (+ nếu income, - nếu expense)
const getBalanceDelta = (type, amount) => (type === 'income' ? amount : -amount)

// GET /api/transactions - Lấy danh sách giao dịch (có lọc theo tháng/năm, loại, ví, danh mục)
router.get('/', (req, res, next) => {
  try {
    const { month, year, type, walletId, categoryId, search } = req.query

    let sql = `
      SELECT t.*,
             w.name AS wallet_name, w.type AS wallet_type, w.color AS wallet_color,
             c.name AS category_name, c.icon AS category_icon, c.color AS category_color
      FROM transactions t
      JOIN wallets w ON t.wallet_id = w.id
      LEFT JOIN categories c ON t.category_id = c.id
      WHERE t.user_id = ?
    `
    const params = [req.user.id]

    if (month && year) {
      const monthStr = String(month).padStart(2, '0')
      sql += ` AND strftime('%Y-%m', t.transaction_date) = ?`
      params.push(`${year}-${monthStr}`)
    }
    if (type === 'income' || type === 'expense') {
      sql += ` AND t.type = ?`
      params.push(type)
    }
    if (walletId) {
      sql += ` AND t.wallet_id = ?`
      params.push(Number(walletId))
    }
    if (categoryId) {
      sql += ` AND t.category_id = ?`
      params.push(Number(categoryId))
    }
    if (search && search.trim()) {
      sql += ` AND (t.note LIKE ? OR c.name LIKE ?)`
      const keyword = `%${search.trim()}%`
      params.push(keyword, keyword)
    }

    sql += ` ORDER BY t.transaction_date DESC, t.id DESC`

    const transactions = db.prepare(sql).all(...params)
    res.json({ success: true, data: transactions })
  } catch (err) {
    next(err)
  }
})

// POST /api/transactions - Thêm giao dịch mới + cập nhật số dư ví
router.post('/', validate(transactionSchema), (req, res, next) => {
  try {
    const { wallet_id, category_id, type, amount, note, transaction_date } = req.body

    // Kiểm tra ví thuộc về user
    const wallet = db
      .prepare('SELECT id FROM wallets WHERE id = ? AND user_id = ?')
      .get(wallet_id, req.user.id)
    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Ví không tồn tại' })
    }

    // Kiểm tra danh mục hợp lệ
    const category = db
      .prepare('SELECT id FROM categories WHERE id = ? AND (is_default = 1 OR user_id = ?)')
      .get(category_id, req.user.id)
    if (!category) {
      return res.status(404).json({ success: false, message: 'Danh mục không tồn tại' })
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

// PUT /api/transactions/:id - Sửa giao dịch + hoàn/cập nhật lại số dư ví
router.put('/:id', validate(transactionSchema), (req, res, next) => {
  try {
    const oldTx = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!oldTx) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' })
    }

    const { wallet_id, category_id, type, amount, note, transaction_date } = req.body

    const wallet = db
      .prepare('SELECT id FROM wallets WHERE id = ? AND user_id = ?')
      .get(wallet_id, req.user.id)
    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Ví không tồn tại' })
    }

    const updatedTx = runTransaction(() => {
      // 1. Hoàn lại số dư giao dịch cũ vào ví cũ
      const revertDelta = -getBalanceDelta(oldTx.type, oldTx.amount)
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        revertDelta,
        oldTx.wallet_id,
        req.user.id
      )

      // 2. Cập nhật dòng giao dịch
      db.prepare(
        `UPDATE transactions
         SET wallet_id = ?, category_id = ?, type = ?, amount = ?, note = ?, transaction_date = ?
         WHERE id = ? AND user_id = ?`
      ).run(wallet_id, category_id, type, amount, note, transaction_date, oldTx.id, req.user.id)

      // 3. Áp dụng số dư giao dịch mới vào ví mới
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

// DELETE /api/transactions/:id - Xóa giao dịch + hoàn lại số dư ví
router.delete('/:id', (req, res, next) => {
  try {
    const oldTx = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!oldTx) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy giao dịch' })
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