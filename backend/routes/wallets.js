const express = require('express')
const { z } = require('zod')
const { db } = require('../db')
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

// GET /api/wallets - Lấy danh sách ví & tổng tài sản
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

// POST /api/wallets - Tạo ví mới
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

// PUT /api/wallets/:id - Cập nhật thông tin ví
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

// DELETE /api/wallets/:id - Xóa ví
router.delete('/:id', (req, res, next) => {
  try {
    const wallet = db
      .prepare('SELECT * FROM wallets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id)

    if (!wallet) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy ví' })
    }

    // Chặn xóa ví duy nhất
    const walletCount = db
      .prepare('SELECT COUNT(*) as count FROM wallets WHERE user_id = ? AND is_archived = 0')
      .get(req.user.id).count
    if (walletCount <= 1) {
      return res.status(400).json({ success: false, message: 'Không thể xóa ví duy nhất của bạn' })
    }

    // Chặn xóa ví đang có giao dịch
    const txCount = db
      .prepare('SELECT COUNT(*) as count FROM transactions WHERE wallet_id = ? AND user_id = ?')
      .get(wallet.id, req.user.id).count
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