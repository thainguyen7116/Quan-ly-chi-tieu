/**
 * ============================================================================
 * budgetService.js — API quản lý Kế hoạch Ngân sách (Tháng / Tuần & Lặp lại)
 * ============================================================================
 * Ánh xạ sang backend/routes/budgets.js.
 */

import api from './api'

export const budgetService = {
  // Lấy kế hoạch ngân sách tháng (tương thích ngược cho TransactionModal)
  getAll: async (month, year) => {
    const res = await api.get('/budgets', { params: { period: 'monthly', month, year } })
    return res.data.data
  },

  // Lấy kế hoạch ngân sách theo kỳ: 'monthly' (month, year) hoặc 'weekly' (weekStart)
  getByPeriod: async ({ period = 'monthly', month, year, weekStart }) => {
    const params =
      period === 'weekly'
        ? { period: 'weekly', weekStart }
        : { period: 'monthly', month, year }
    const res = await api.get('/budgets', { params })
    return res.data.data
  },

  // Lập ngân sách mới (tháng hoặc tuần, có thể kèm `is_recurring: true`)
  create: async (data) => {
    const res = await api.post('/budgets', data)
    return { ...res.data.data, warning: res.data.warning || null }
  },

  // Điều chỉnh hạn mức (và trạng thái lặp lại) của ngân sách đã lập
  update: async (id, data) => {
    const res = await api.put(`/budgets/${id}`, data)
    return { ...res.data.data, warning: res.data.warning || null }
  },

  // Xóa ngân sách 1 kỳ (`period`: 'monthly' | 'weekly', `stopRecurring`: true nếu muốn ngưng lặp luôn)
  remove: async (id, { period = 'monthly', stopRecurring = false } = {}) => {
    const res = await api.delete(`/budgets/${id}`, {
      params: { period, stopRecurring: stopRecurring ? 'true' : 'false' },
    })
    return res.data
  },

  // Ngưng tự động lặp lại cho các kỳ tương lai (giữ nguyên các kỳ đã tạo)
  stopRecurring: async (recurringId) => {
    const res = await api.post(`/budgets/recurring/${recurringId}/stop`)
    return res.data
  },
}
