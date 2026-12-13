/**
 * ============================================================================
 * feedbackService.js — API gửi góp ý & đánh giá 1-5 sao phía người dùng
 * ============================================================================
 */

import api from './api'

export const feedbackService = {
  // Gửi góp ý & đánh giá 1-5 sao tới quản trị viên
  submit: async (data) => {
    const res = await api.post('/feedback', data)
    return res.data
  },

  // Lấy lịch sử góp ý đã gửi của chính user hiện tại (kèm phản hồi của Admin)
  getMine: async () => {
    const res = await api.get('/feedback/mine')
    return res.data.data
  },
}
