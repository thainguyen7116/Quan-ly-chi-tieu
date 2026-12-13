/**
 * API THÔNG BÁO CẬP NHẬT TỪ CHỦ DỰ ÁN (/api/announcements)
 * ------------------------------------------------------------
 * Cung cấp dữ liệu cho Chuông thông báo ở giao diện người dùng:
 * - GET  /api/announcements          -> danh sách thông báo kèm cờ `is_read` và tổng `unreadCount`
 * - POST /api/announcements/:id/read -> đánh dấu 1 thông báo là đã đọc cho user hiện tại
 * - POST /api/announcements/read-all -> đánh dấu tất cả thông báo là đã đọc
 */
const express = require('express')
const { db, runTransaction } = require('../db')
const authMiddleware = require('../middleware/auth')

const router = express.Router()
router.use(authMiddleware)

// GET /api/announcements — Lấy danh sách thông báo + đếm số tin chưa đọc của user hiện tại
router.get('/', async (req, res, next) => {
  try {
    const rows = await db
      .prepare(
        `SELECT
           a.id,
           a.title,
           a.content,
           a.type,
           a.version,
           a.created_at,
           u.full_name AS author_name,
           CASE WHEN r.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_read
         FROM announcements a
         LEFT JOIN users u ON u.id = a.admin_id
         LEFT JOIN announcement_reads r
           ON r.announcement_id = a.id AND r.user_id = ?
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT 30`
      )
      .all(req.user.id)

    const announcements = rows.map((row) => ({
      ...row,
      is_read: Boolean(row.is_read),
    }))
    const unreadCount = announcements.reduce((sum, item) => sum + (item.is_read ? 0 : 1), 0)

    res.json({
      success: true,
      data: { announcements, unreadCount },
    })
  } catch (err) {
    next(err)
  }
})

// POST /api/announcements/read-all — Đánh dấu toàn bộ thông báo là đã đọc (đặt trước /:id/read)
router.post('/read-all', async (req, res, next) => {
  try {
    const unreadRows = await db
      .prepare(
        `SELECT a.id
         FROM announcements a
         LEFT JOIN announcement_reads r
           ON r.announcement_id = a.id AND r.user_id = ?
         WHERE r.user_id IS NULL`
      )
      .all(req.user.id)

    if (unreadRows.length > 0) {
      await runTransaction(async () => {
        for (const row of unreadRows) {
          await db
            .prepare(
              `INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id)
               VALUES (?, ?)`
            )
            .run(req.user.id, row.id)
        }
      })
    }

    res.json({ success: true, message: 'Đã đánh dấu đọc tất cả thông báo' })
  } catch (err) {
    next(err)
  }
})

// POST /api/announcements/:id/read — Đánh dấu 1 thông báo cụ thể là đã đọc
router.post('/:id/read', async (req, res, next) => {
  try {
    const announcementId = Number(req.params.id)
    if (!Number.isInteger(announcementId) || announcementId <= 0) {
      return res.status(400).json({ success: false, message: 'ID thông báo không hợp lệ' })
    }

    const exists = await db.prepare('SELECT id FROM announcements WHERE id = ?').get(announcementId)
    if (!exists) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông báo' })
    }

    await db
      .prepare(
        `INSERT OR IGNORE INTO announcement_reads (user_id, announcement_id)
         VALUES (?, ?)`
      )
      .run(req.user.id, announcementId)

    res.json({ success: true })
  } catch (err) {
    next(err)
  }
})

module.exports = router
