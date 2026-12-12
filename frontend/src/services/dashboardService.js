/**
 * ============================================================================
 * dashboardService.js — API tổng hợp dữ liệu trang Tổng quan (Dashboard)
 * ============================================================================
 * Ánh xạ sang backend/routes/dashboard.js:
 *  - `getSummary`: tổng số dư ví, thu/chi tháng, cơ cấu chi theo danh mục, giao dịch gần đây
 *  - `getTrends`: chuỗi thu/chi nhiều tháng gần nhất cho biểu đồ cột so sánh
 */

import api from './api'

export const dashboardService = {
  // Lấy số liệu tổng quan theo tháng/năm đang chọn (số dư, tổng thu/chi, cơ cấu danh mục, giao dịch gần đây)
  getSummary: async (month, year) => {
    const res = await api.get('/dashboard/summary', { params: { month, year } })
    // Trả trực tiếp object tổng hợp trong `res.data.data`
    return res.data.data
  },

  // Lấy xu hướng Thu - Chi theo N tháng gần nhất (mặc định 6 tháng) để vẽ biểu đồ so sánh
  getTrends: async (months = 6) => {
    const res = await api.get('/dashboard/trends', { params: { months } })
    // Trả trực tiếp mảng dữ liệu theo từng tháng
    return res.data.data
  },
}