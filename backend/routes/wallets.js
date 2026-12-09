const express = require('express')
const { z } = require('zod')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
router.use(authMiddleware)

const walletSchema = z.object({
  name: z.string().trim().min(1, 'Tên ví không được để trống').max(50, 'Tên ví tối đa 50 ký tự'),
  type: z.enum(['cash', 'bank', 'ewallet'], { message: 'Loại ví phải là cash, bank hoặc ewallet' }),
  balance: z.coerce.number().int('Số dư phải là số nguyên').default(0),
  icon: z.string().trim().default('wallet'),
  color: z.string().trim().default('#0D9488'),
})

const transferSchema = z.object({
  from_wallet_id: z.coerce.number().int().positive('Vui lòng chọn ví nguồn'),
  to_wallet_id: z.coerce.number().int().positive('Vui lòng chọn ví đích'),
  amount: z.coerce.number().int('Số tiền phải là số nguyên').positive('Số tiền phải lớn hơn 0'),
  transaction_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày giao dịch phải theo định dạng YYYY-MM-DD'),
  note: z.string().trim().max(200).optional().default(''),
})

// GET /api/wallets
router.get('/', (req, res, next) => {
  try {
    const wallets = db
      .prepare('SELECT * FROM wallets WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC')
      .all(req.user.id)

    const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0)
    res.json({ success: true, data: { wallets, totalBalance } })
  } catch (err) {
    next(err)
  }
})

// POST /api/wallets
router.post('/', validate(walletSchema), (req, res, next) => {
  try {
    const { name, type, balance, icon, color } = req.body
    const result = db
      .prepare(
        'INSERT INTO wallets (user_id, name, type, balance, icon, color) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(req.user.id, name, type, balance, icon, color)

    const wallet = db.prepare('SELECT * FROM wallets WHERE id = ?').get(Number(result.lastInsertRowid))
    res.status(201).json({ success: true, data: wallet })
  } catch (err) {
    next(err)
  }
})

// POST /api/wallets/transfer - Chuyển tiền nội bộ giữa 2 ví
router.post('/transfer', validate(transferSchema), (req, res, next) => {
  try {
    const { from_wallet_id, to_wallet_id, amount, transaction_date, note } = req.body

    if (from_wallet_id === to_wallet_id) {
      return res.status(400).json({ success: false, message: 'Ví nguồn và ví đích phải khác nhau' })
    }

    const fromWallet = db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(from_wallet_id, req.user.id)
    const toWallet = db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(to_wallet_id, req.user.id)

    if (!fromWallet || !toWallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví nguồn hoặc ví đích' })
    }

    runTransaction(() => {
      db.prepare('UPDATE wallets SET balance = balance - ? WHERE id = ? AND user_id = ?').run(
        amount,
        fromWallet.id,
        req.user.id
      )
      db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ? AND user_id = ?').run(
        amount,
        toWallet.id,
        req.user.id
      )

      const transferNote = note
        ? `Chuyển ${fromWallet.name} → ${toWallet.name}: ${note}`
        : `Chuyển ${fromWallet.name} → ${toWallet.name}`

      db.prepare(
        `INSERT INTO transactions (user_id, wallet_id, to_wallet_id, category_id, type, amount, note, transaction_date)
         VALUES (?, ?, ?, NULL, 'transfer', ?, ?, ?)`
      ).run(req.user.id, fromWallet.id, toWallet.id, amount, transferNote, transaction_date)
    })

    res.status(201).json({ success: true, message: 'Chuyển tiền giữa các ví thành công' })
  } catch (err) {
    next(err)
  }
})

// PUT /api/wallets/:id
router.put('/:id', validate(walletSchema.partial()), (req, res, next) => {
  try {
    const wallet = db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví' })
    }

    const updated = {
      name: req.body.name ?? wallet.name,
      type: req.body.type ?? wallet.type,
      balance: req.body.balance ?? wallet.balance,
      icon: req.body.icon ?? wallet.icon,
      color: req.body.color ?? wallet.color,
    }

    db.prepare(
      'UPDATE wallets SET name = ?, type = ?, balance = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?'
    ).run(updated.name, updated.type, updated.balance, updated.icon, updated.color, wallet.id, req.user.id)

    const newWallet = db.prepare('SELECT * FROM wallets WHERE id = ?').get(wallet.id)
    res.json({ success: true, data: newWallet })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/wallets/:id
router.delete('/:id', (req, res, next) => {
  try {
    const wallet = db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví' })
    }

    const walletCount = db
      .prepare('SELECT COUNT(*) as count FROM wallets WHERE user_id = ? AND is_archived = 0')
      .get(req.user.id).count
    if (walletCount <= 1) {
      return res.status(400).json({ success: false, message: 'Không thể xóa ví duy nhất của bạn' })
    }

    const txCount = db
      .prepare('SELECT COUNT(*) as count FROM transactions WHERE (wallet_id = ? OR to_wallet_id = ?) AND user_id = ?')
      .get(wallet.id, wallet.id, req.user.id).count
    if (txCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Ví này đang có giao dịch, không thể xóa',
      })
    }

    db.prepare('DELETE FROM wallets WHERE id = ? AND user_id = ?').run(wallet.id, req.user.id)
    res.json({ success: true, message: 'Đã xóa ví thành công' })
  } catch (err) {
    next(err)
  }
})

module.exports = router