/**
 * API QUẢN LÝ DANH MỤC THU / CHI (/api/categories)
 * ------------------------------------------------------------
 * Kết hợp 2 nguồn danh mục:
 * - Danh mục mặc định của hệ thống (`is_default = 1`, `user_id = NULL`): chỉ xem, không sửa/xóa.
 * - Danh mục cá nhân do user tự tạo (`is_default = 0`, `user_id = req.user.id`): được thêm/sửa/xóa
 *   (nhưng không xóa được nếu danh mục đó đã có giao dịch gắn vào).
 *
 * Danh sách endpoint:
 * - GET    /api/categories?type=expense|income -> lấy toàn bộ danh mục (mặc định + cá nhân), có thể lọc theo loại
 * - POST   /api/categories                     -> tạo danh mục cá nhân mới (chống trùng tên trong cùng loại)
 * - PUT    /api/categories/:id                 -> sửa danh mục cá nhân (chặn sửa danh mục mặc định)
 * - DELETE /api/categories/:id                 -> xóa danh mục cá nhân chưa có giao dịch phát sinh
 */

// ============================================================
// KHỞI TẠO MODULE & MIDDLEWARE CHUNG
// ============================================================
const express = require('express')
const { z } = require('zod')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
// Bảo vệ toàn bộ route danh mục bằng JWT; gắn `req.user.id` để phân quyền danh mục cá nhân
router.use(authMiddleware)

// ============================================================
// SCHEMA KIỂM TRA DỮ LIỆU ĐẦU VÀO (ZOD)
// ============================================================

// Schema kiểm tra dữ liệu khi tạo danh mục mới (và dùng `.partial()` khi sửa từng trường ở PUT /:id)
const categorySchema = z.object({
  // Tên danh mục: cắt khoảng trắng thừa, bắt buộc từ 1 đến 40 ký tự
  name: z.string().trim().min(1, 'Vui lòng nhập tên mục chi tiêu').max(40, 'Tên mục tối đa 40 ký tự'),
  // Phân loại danh mục: chỉ cho phép 'income' (Thu nhập) hoặc 'expense' (Chi tiêu)
  type: z.enum(['income', 'expense'], { message: 'Loại danh mục phải là income hoặc expense' }),
  // Tên icon đại diện cho danh mục trên UI, mặc định 'tag' nếu không chọn
  icon: z.string().trim().default('tag'),
  // Mã màu hiển thị badge và lát biểu đồ tròn, mặc định xám trung tính '#64748B'
  color: z.string().trim().default('#64748B'),
})

// ============================================================
// CÁC ENDPOINT QUẢN LÝ DANH MỤC
// ============================================================

// GET /api/categories?type=expense|income - Lấy danh sách danh mục hiển thị cho người dùng
router.get('/', async (req, res, next) => {
  try {
    // Bước 1: Đọc bộ lọc tùy chọn `type` từ query string (`income` hoặc `expense`)
    const { type } = req.query

    // Bước 2: Khởi tạo câu SQL lấy đồng thời danh mục mặc định của hệ thống (`is_default = 1`)
    // VÀ danh mục riêng do chính user tạo (`user_id = ?`)
    let sql = 'SELECT * FROM categories WHERE (is_default = 1 OR user_id = ?)'
    const params = [req.user.id]

    // Bước 3: Nếu client truyền `type` hợp lệ thì nối thêm điều kiện lọc theo loại thu/chi
    if (type === 'income' || type === 'expense') {
      sql += ' AND type = ?'
      params.push(type)
    }

    // Bước 4: Sắp xếp danh mục mặc định lên trước (`is_default DESC`), sau đó theo thứ tự ID tăng dần (`id ASC`)
    sql += ' ORDER BY is_default DESC, id ASC'
    const categories = await db.prepare(sql).all(...params)

    // Bước 5: Trả danh sách danh mục về frontend
    res.json({ success: true, data: categories })
  } catch (err) {
    next(err)
  }
})

// POST /api/categories - Tạo danh mục riêng cho người dùng hiện tại
router.post('/', validate(categorySchema), async (req, res, next) => {
  try {
    // Bước 1: Lấy dữ liệu đã được Zod chuẩn hóa (trim + giá trị mặc định cho `icon`, `color`)
    const { name, type, icon, color } = req.body

    // Bước 2: Kiểm tra trùng tên (không phân biệt hoa/thường nhờ `LOWER(...)`) trong cùng nhóm `type`
    // So khớp trên cả danh mục mặc định lẫn danh mục cá nhân của user để tránh tạo trùng với mục hệ thống
    const existing = await db
      .prepare(
        'SELECT id FROM categories WHERE type = ? AND LOWER(name) = LOWER(?) AND (is_default = 1 OR user_id = ?)'
      )
      .get(type, name, req.user.id)

    // Nếu đã tồn tại danh mục trùng tên & loại thì trả HTTP 409 (Conflict)
    if (existing) {
      return res.status(409).json({ success: false, message: 'Mục này đã có sẵn trong danh sách' })
    }

    // Bước 3: Thêm bản ghi danh mục mới vào bảng `categories` với `is_default = 0` (đánh dấu là danh mục cá nhân)
    const result = await db
      .prepare(
        'INSERT INTO categories (user_id, name, type, icon, color, is_default) VALUES (?, ?, ?, ?, ?, 0)'
      )
      .run(req.user.id, name, type, icon, color)

    // Bước 4: Truy vấn lại bản ghi vừa chèn để trả đầy đủ dữ liệu kèm mã HTTP 201 (Created)
    const category = await db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid))
    res.status(201).json({ success: true, data: category })
  } catch (err) {
    next(err)
  }
})

// PUT /api/categories/:id - Sửa danh mục riêng của người dùng
// Dùng `categorySchema.partial()` để cho phép cập nhật 1 hoặc nhiều trường tùy ý mà không cần gửi lại cả object
router.put('/:id', validate(categorySchema.partial()), async (req, res, next) => {
  try {
    // Bước 1: Tìm danh mục theo `id`, bắt buộc thuộc về `req.user.id` VÀ `is_default = 0`
    // Điều kiện `is_default = 0` đảm bảo không ai có thể sửa danh mục mặc định của hệ thống
    const category = await db
      .prepare('SELECT * FROM categories WHERE id = ? AND user_id = ? AND is_default = 0')
      .get(req.params.id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy danh mục cá nhân' })
    }

    // Bước 2: Gộp giá trị mới gửi lên với giá trị cũ trong DB (chỉ ghi đè các trường được truyền vào `req.body`)
    const updated = {
      name: req.body.name ?? category.name,
      type: req.body.type ?? category.type,
      icon: req.body.icon ?? category.icon,
      color: req.body.color ?? category.color,
    }

    // Bước 3: Lưu các thay đổi vào bảng `categories` (kèm `user_id = ?` ở mệnh đề WHERE để cách ly dữ liệu)
    await db.prepare(
      'UPDATE categories SET name = ?, type = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?'
    ).run(updated.name, updated.type, updated.icon, updated.color, category.id, req.user.id)

    // Bước 4: Đọc lại bản ghi sau khi cập nhật và trả về cho client
    const newCat = await db.prepare('SELECT * FROM categories WHERE id = ?').get(category.id)
    res.json({ success: true, data: newCat })
  } catch (err) {
    next(err)
  }
})

// DELETE /api/categories/:id - Xóa danh mục riêng
router.delete('/:id', async (req, res, next) => {
  try {
    // Bước 1: Kiểm tra danh mục có tồn tại, thuộc user hiện tại và KHÔNG phải danh mục mặc định (`is_default = 0`)
    const category = await db
      .prepare('SELECT * FROM categories WHERE id = ? AND user_id = ? AND is_default = 0')
      .get(req.params.id, req.user.id)

    if (!category) {
      return res.status(404).json({ success: false, message: 'Không thể xóa danh mục mặc định hoặc không tồn tại' })
    }

    // Bước 2: Đếm số giao dịch trong bảng `transactions` đang tham chiếu tới `category.id` này
    // Nếu đã có giao dịch gắn với danh mục thì chặn xóa để bảo toàn báo cáo thống kê theo danh mục
    const txCount = (
      await db
        .prepare('SELECT COUNT(*) as count FROM transactions WHERE category_id = ? AND user_id = ?')
        .get(category.id, req.user.id)
    ).count
    if (txCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Danh mục đang có giao dịch, không thể xóa',
      })
    }

    // Bước 3: Thực hiện xóa bản ghi khỏi bảng `categories` và trả thông báo thành công
    await db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(category.id, req.user.id)
    res.json({ success: true, message: 'Đã xóa danh mục thành công' })
  } catch (err) {
    next(err)
  }
})

module.exports = router