/**
 * ============================================================================
 * walletService.js — API gọi các thao tác Ví / Nguồn tiền
 * ============================================================================
 * Ánh xạ sang backend/routes/wallets.js:
 *  - CRUD ví (Tiền mặt, Ngân hàng, Ví điện tử...)
 *  - Chuyển tiền nội bộ giữa 2 ví (không ảnh hưởng thống kê Thu/Chi)
 */

import api from './api'

export const walletService = {
  // Lấy danh sách tất cả ví của người dùng hiện tại (trả thẳng mảng dữ liệu trong `res.data.data`)
  getAll: async () => {
    const res = await api.get('/wallets')
    return res.data.data
  },

  // Tạo ví mới với tên, loại ví, icon/màu sắc và số dư ban đầu
  create: async (data) => {
    const res = await api.post('/wallets', data)
    return res.data.data
  },

  // Cập nhật thông tin hoặc điều chỉnh số dư ví theo `id`
  update: async (id, data) => {
    const res = await api.put(`/wallets/${id}`, data)
    return res.data.data
  },

  // Xóa ví theo `id` (backend chỉ cho phép xóa khi chưa có giao dịch gắn với ví này)
  remove: async (id) => {
    const res = await api.delete(`/wallets/${id}`)
    // Trả nguyên `res.data` để UI đọc được thông báo xác nhận từ server
    return res.data
  },

  // Chuyển tiền từ ví nguồn sang ví đích (trừ ví A, cộng ví B trong 1 transaction DB)
  transfer: async (data) => {
    const res = await api.post('/wallets/transfer', data)
    // Trả toàn bộ payload phản hồi (thông báo + thông tin giao dịch chuyển ví)
    return res.data
  },
}