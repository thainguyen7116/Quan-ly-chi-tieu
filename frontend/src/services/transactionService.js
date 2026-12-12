/**
 * ============================================================================
 * transactionService.js — API quản lý Giao dịch Thu / Chi / Chuyển ví
 * ============================================================================
 * Ánh xạ sang backend/routes/transactions.js.
 *
 * Điểm quan trọng trong luồng dữ liệu:
 *  - `create` và `update` trả về thêm object `alerts` (do backend tính toán)
 *    gồm `budgetAlert` (cảnh báo sắp/vượt ngân sách danh mục) và `incomeAlert`
 *    (cảnh báo tổng chi vượt thu nhập tháng), để TransactionModal hiển thị toast.
 */

import api from './api'

export const transactionService = {
  // Lấy danh sách giao dịch kèm bộ lọc (tháng, năm, loại, ví, danh mục, từ khóa, phân trang)
  getAll: async (params = {}) => {
    const res = await api.get('/transactions', { params })
    // Trả về object danh sách giao dịch & metadata phân trang trong `res.data.data`
    return res.data.data
  },

  // Tạo giao dịch mới; gộp thêm `alerts` từ response gốc để UI hiển thị cảnh báo ngân sách/thu nhập
  create: async (data) => {
    const res = await api.post('/transactions', data)
    // Giữ nguyên dữ liệu giao dịch mới tạo và gắn kèm `alerts` (mặc định `null` nếu không có cảnh báo)
    return { ...res.data.data, alerts: res.data.alerts || null }
  },

  // Cập nhật giao dịch theo `id` (backend tự hoàn số dư ví cũ và trừ/cộng ví mới)
  update: async (id, data) => {
    const res = await api.put(`/transactions/${id}`, data)
    // Gắn lại `alerts` mới tính toán sau khi thay đổi số tiền/danh mục/ngày giao dịch
    return { ...res.data.data, alerts: res.data.alerts || null }
  },

  // Xóa giao dịch theo `id` (backend tự hoàn lại số dư vào ví tương ứng)
  remove: async (id) => {
    const res = await api.delete(`/transactions/${id}`)
    return res.data
  },
}