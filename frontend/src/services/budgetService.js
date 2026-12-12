/**
 * ============================================================================
 * budgetService.js — API quản lý Kế hoạch Ngân sách theo tháng
 * ============================================================================
 * Ánh xạ sang backend/routes/budgets.js.
 *
 * Điểm quan trọng trong luồng dữ liệu:
 *  - `getAll(month, year)` trả về toàn bộ kế hoạch tháng kèm số thực tế đã chi,
 *    tổng thu nhập tháng, tổng số dư ví và các cờ cảnh báo vượt thu nhập/vượt hạn mức.
 *  - `create` và `update` trả thêm `warning` nếu tổng kế hoạch tháng vượt quá
 *    thu nhập tháng (hoặc vượt tổng số dư ví), để BudgetModal nhắc người dùng.
 */

import api from './api'

export const budgetService = {
  // Lấy kế hoạch ngân sách + tổng hợp thực chi của 1 tháng/năm cụ thể
  getAll: async (month, year) => {
    const res = await api.get('/budgets', { params: { month, year } })
    // Trả về danh sách hạn mức theo danh mục cùng các chỉ số tổng hợp tháng
    return res.data.data
  },

  // Lập ngân sách mới cho một danh mục chi tiêu trong tháng
  create: async (data) => {
    const res = await api.post('/budgets', data)
    // Kèm theo `warning` (nếu tổng ngân sách vượt thu nhập tháng hoặc tổng số dư ví) để UI nhắc nhở
    return { ...res.data.data, warning: res.data.warning || null }
  },

  // Điều chỉnh hạn mức ngân sách đã lập theo `id`
  update: async (id, data) => {
    const res = await api.put(`/budgets/${id}`, data)
    // Trả bản ghi đã cập nhật cùng cảnh báo mới (nếu có) sau khi đổi hạn mức
    return { ...res.data.data, warning: res.data.warning || null }
  },

  // Xóa ngân sách của danh mục trong tháng theo `id`
  remove: async (id) => {
    const res = await api.delete(`/budgets/${id}`)
    return res.data
  },
}