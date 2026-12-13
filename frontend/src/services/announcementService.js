/**
 * ============================================================================
 * announcementService.js — API lấy & đánh dấu đọc Thông báo cập nhật từ chủ dự án
 * ============================================================================
 */

import api from './api'

export const announcementService = {
  // Lấy danh sách thông báo kèm số lượng chưa đọc (`unreadCount`) cho chuông thông báo
  getAll: async () => {
    const res = await api.get('/announcements')
    return res.data.data
  },

  // Đánh dấu đã đọc 1 thông báo cụ thể
  markRead: async (id) => {
    const res = await api.post(`/announcements/${id}/read`)
    return res.data
  },

  // Đánh dấu đã đọc toàn bộ thông báo
  markAllRead: async () => {
    const res = await api.post('/announcements/read-all')
    return res.data
  },
}
