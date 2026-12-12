/**
 * ============================================================================
 * categoryService.js — API quản lý Danh mục Thu / Chi
 * ============================================================================
 * Ánh xạ sang backend/routes/categories.js.
 * Truyền `type` ('income' | 'expense') để lọc, hoặc bỏ trống để lấy tất cả.
 */

import api from './api'

export const categoryService = {
  // Lấy danh sách danh mục; chỉ gắn query `?type=...` khi truyền `type` ('income' | 'expense')
  getAll: async (type) => {
    const res = await api.get('/categories', { params: type ? { type } : {} })
    // Bóc tách mảng danh mục từ trường `data` của response chuẩn
    return res.data.data
  },

  // Tạo danh mục mới (tên, loại thu/chi, tên icon SVG, mã màu hex)
  create: async (data) => {
    const res = await api.post('/categories', data)
    return res.data.data
  },

  // Cập nhật thông tin danh mục đã có theo `id`
  update: async (id, data) => {
    const res = await api.put(`/categories/${id}`, data)
    return res.data.data
  },

  // Xóa danh mục theo `id` (backend chặn nếu danh mục đang được giao dịch hoặc ngân sách sử dụng)
  remove: async (id) => {
    const res = await api.delete(`/categories/${id}`)
    // Trả nguyên response body để nơi gọi đọc `message` nếu cần
    return res.data
  },
}