const express = require('express')
const { z } = require('zod')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
router.use(authMiddleware)

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên mục chi tiêu').max(40, 'Tên mục tối đa 40 ký tự'),
  type: z.enum(['income', 'expense'], { message: 'Loại danh mục phải là income hoặc expense' }),
  icon: z.string().trim().default('tag'),
  color: z.string().trim().default('#64748B'),
})

// GET /api/categories?type=expense|income
router.get('/', (req, res, next) => {
  try {
    const { type } = req.query
    let sql = 'SELECT * FROM categories WHERE (is_default = 1 OR user_id = ?)'
    const params = [req.user.id]

    if (type === 'income' || type === 'expense') {
      sql += ' AND type = ?'
      params.push(type)
    }

    sql += ' ORDER BY is_default DESC, id ASC'
    const categories = db.prepare(sql).all(...params)
    res.json({ success: true, data: categories })
  } catch (err) {
    next(err)
  }
})

// POST /api/categories - Tạo danh mục riêng
router.post('/', validate(categorySchema), (req, res, next) => {
  try {
    const { name, type, icon, color } = req.body

    const existing = db
      .prepare(
        'SELECT id FROM categories WHERE type = ? AND LOWER(name) = LOWER(?) AND (is_default = 1 OR user_id = ?)'
      )
      .get(type, name, req.user.id)

    if (existing) {
      return res.status(409).json({ success: false, message: 'Mục này đã có sẵn trong danh sách' })
    }

    const result = db
      .prepare(
        'INSERT INTO categories (user_id, name, type, icon, color, is_default) VALUES (?, ?, ?, ?, ?, 0)'
      )
      .run(req.user.id, name, type, icon, color)

    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid))
    res.status(201).json({ success: true, data: category })
  } catch (err) {
    next(err)
  }
})

// PUT /api/categories/:id - Sửa danh mục riêng
router.put('/:id', validate(categorySchema.partial()), (req, res, next) => {
  try {
    const category = db
      .prepare('SELECT * FROM categories WHERE id = ? AND user_id = ? AND is_default = 0')
      .get(req.params.id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy danh mục cá nhân' })
    }

    const updated = {
      name: req.body.name ?? category.name,
      type: req.body.type ?? category.type,
      icon: req.body.icon ?? category.icon,
      color: req.body.color ?? category.color,
    }

    db.prepare(
      'UPDATE categories SET name = ?, type = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?'
    ).run(updated.name, updated.type, updated.icon, updated.color, category.id, req.user.id)

    const newCat = db.prepare('SELECT * FROM categories WHERE id = ?').get(category.id)
    res.json({ success: true, data: newCat })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/categories/:id - Xóa danh mục riêng
router.delete('/:id', (req, res, next) => {
  try {
    const category = db
      .prepare('SELECT * FROM categories WHERE id = ? AND user_id = ? AND is_default = 0')
      .get(req.params.id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Không thể xóa danh mục mặc định hoặc không tồn tại' })
    }

    const txCount = db
      .prepare('SELECT COUNT(*) as count FROM transactions WHERE category_id = ? AND user_id = ?')
      .get(category.id, req.user.id).count
    if (txCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Danh mục đang có giao dịch, không thể xóa',
      })
    }

    db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(category.id, req.user.id)
    res.json({ success: true, message: 'Đã xóa danh mục thành công' })
  } catch (err) {
    next(err)
  }
})

module.exports = router