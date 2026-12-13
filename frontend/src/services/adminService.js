/**
 * SERVICE GỌI API QUẢN TRỊ (/api/admin/*)
 * Chỉ sử dụng trong trang `Admin.jsx` (yêu cầu tài khoản có `role === 'admin'`).
 */
import api from './api'

export const adminService = {
  // Lấy số liệu tổng quan toàn hệ thống (tổng user, hoạt động, thống kê giao dịch...)
  getOverview: () => api.get('/admin/overview').then((res) => res.data.data),

  // Lấy danh sách người dùng có hỗ trợ tìm kiếm, lọc trạng thái/vai trò và phân trang
  getUsers: (params = {}) => api.get('/admin/users', { params }).then((res) => res.data.data),

  // Lấy hồ sơ chi tiết và thống kê tài chính của một người dùng theo `id`
  getUserDetail: (id) => api.get(`/admin/users/${id}`).then((res) => res.data.data),

  // Cập nhật vai trò người dùng ('user' | 'admin')
  updateRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }).then((res) => res.data),

  // Khóa hoặc mở khóa tài khoản người dùng ('active' | 'locked')
  updateStatus: (id, status) =>
    api.patch(`/admin/users/${id}/status`, { status }).then((res) => res.data),

  // Buộc đăng xuất toàn bộ phiên đang mở của người dùng (tăng `token_version` ở backend)
  forceLogout: (id) => api.post(`/admin/users/${id}/force-logout`).then((res) => res.data),

  // Cấp lại mật khẩu mới cho người dùng từ trang quản trị
  resetPassword: (id, payload = {}) =>
    api.post(`/admin/users/${id}/reset-password`, payload).then((res) => res.data),

  // Xóa vĩnh viễn một tài khoản người dùng và dữ liệu liên quan
  deleteUser: (id) => api.delete(`/admin/users/${id}`).then((res) => res.data),

  // Lấy nhật ký thao tác quản trị gần nhất (mặc định 40 bản ghi)
  getAuditLogs: (limit = 40) =>
    api.get('/admin/audit-logs', { params: { limit } }).then((res) => res.data.data),

  // === Góp ý & Đánh giá 1-5 sao ===
  getFeedbacks: (params = {}) =>
    api.get('/admin/feedbacks', { params }).then((res) => res.data.data),

  updateFeedback: (id, payload) =>
    api.patch(`/admin/feedbacks/${id}`, payload).then((res) => res.data),

  markAllFeedbacksRead: () =>
    api.post('/admin/feedbacks/mark-all-read').then((res) => res.data),

  deleteFeedback: (id) =>
    api.delete(`/admin/feedbacks/${id}`).then((res) => res.data),

  // === Bảng xếp hạng (Rank) user hoạt động nhiều nhất ===
  getRankings: () =>
    api.get('/admin/rankings').then((res) => res.data.data),

  // === Thông báo cập nhật / tính năng mới cho toàn bộ người dùng ===
  getAnnouncements: () =>
    api.get('/admin/announcements').then((res) => res.data.data),

  createAnnouncement: (payload) =>
    api.post('/admin/announcements', payload).then((res) => res.data),

  deleteAnnouncement: (id) =>
    api.delete(`/admin/announcements/${id}`).then((res) => res.data),
}
