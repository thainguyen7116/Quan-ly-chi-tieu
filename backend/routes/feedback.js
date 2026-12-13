/**
 * API GÓP Ý & ĐÁNH GIÁ 1-5 SAO (/api/feedback)
 * ------------------------------------------------------------
 * Cho phép người dùng đã đăng nhập chấm điểm 1-5 sao, gửi góp ý cải thiện
 * và xem lại các góp ý đã gửi kèm phản hồi từ quản trị viên.
 * - POST /api/feedback      -> gửi góp ý & đánh giá sao mới (trạng thái ban đầu 'unread' để báo ở mục Admin)
 * - GET  /api/feedback/mine -> lấy danh sách góp ý do chính người dùng hiện tại đã gửi
 */
const express = require('express')
const { z } = require('zod')
const { db } = require('../db')
const authMiddleware = require('../middleware/auth')
const validate = require('../middleware/validate')

const router = express.Router()
// Mọi endpoint góp ý đều yêu cầu đăng nhập hợp lệ
router.use(authMiddleware)

// Schema kiểm tra dữ liệu góp ý: bắt buộc 1-5 sao và nội dung từ 5 đến 1000 ký tự
const createFeedbackSchema = z.object({
  rating: z.coerce
    .number({ message: 'Vui lòng chọn số sao đánh giá' })
    .int('Số sao phải là số nguyên')
    .min(1, 'Đánh giá tối thiểu 1 sao')
    .max(5, 'Đánh giá tối đa 5 sao'),
  category: z
    .enum(['feature', 'ui', 'bug', 'general'], { message: 'Chủ đề góp ý không hợp lệ' })
    .optional()
    .default('general'),
  content: z
    .string({ message: 'Vui lòng nhập nội dung góp ý' })
    .trim()
    .min(5, 'Nội dung góp ý tối thiểu 5 ký tự')
    .max(1000, 'Nội dung góp ý tối đa 1000 ký tự'),
})

// POST /api/feedback — Gửi góp ý & đánh giá mới
router.post('/', validate(createFeedbackSchema), async (req, res, next) => {
  try {
    const { rating, category, content } = req.body

    const result = await db
      .prepare(
        `INSERT INTO feedbacks (user_id, rating, category, content, status)
         VALUES (?, ?, ?, ?, 'unread')`
      )
      .run(req.user.id, rating, category, content)

    const created = await db
      .prepare('SELECT id, rating, category, content, status, admin_reply, created_at FROM feedbacks WHERE id = ?')
      .get(result.lastInsertRowid)

    res.status(201).json({
      success: true,
      message: 'Cảm ơn bạn đã gửi đánh giá và góp ý!',
      data: created,
    })
  } catch (err) {
    next(err)
  }
})

// GET /api/feedback/mine — Xem lịch sử góp ý đã gửi của chính user hiện tại
router.get('/mine', async (req, res, next) => {
  try {
    const list = await db
      .prepare(
        `SELECT id, rating, category, content, status, admin_reply, created_at
         FROM feedbacks
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 20`
      )
      .all(req.user.id)

    res.json({ success: true, data: list })
  } catch (err) {
    next(err)
  }
})

module.exports = router
