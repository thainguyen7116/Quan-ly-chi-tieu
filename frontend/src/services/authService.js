/**
 * SERVICE GỌI API XÁC THỰC & TÀI KHOẢN (/api/auth/*)
 * Gom toàn bộ request đăng ký 3 bước, đăng nhập, quên mật khẩu OTP 3 bước,
 * cập nhật hồ sơ, đổi avatar, đổi tùy chọn (theme/tiền tệ) và bảo mật phiên.
 */
import api from './api'

export const authService = {
  // Nhóm đăng ký tài khoản (luồng trực tiếp 1 bước và luồng xác thực email OTP 3 bước)
  register: (payload) => api.post('/auth/register', payload),
  sendRegisterOtp: (payload) => api.post('/auth/register/send-otp', payload),
  verifyRegisterOtp: (payload) => api.post('/auth/register/verify-otp', payload),
  completeRegister: (payload) => api.post('/auth/register/complete', payload),

  // Đăng nhập bằng email và mật khẩu
  login: (payload) => api.post('/auth/login', payload),

  // Nhóm khôi phục mật khẩu 3 bước: gửi OTP -> xác minh OTP -> đặt mật khẩu mới
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload),
  verifyOtp: (payload) => api.post('/auth/verify-otp', payload),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),

  // Lấy thông tin tài khoản hiện đang đăng nhập từ JWT
  getMe: () => api.get('/auth/me'),

  // Nhóm cập nhật hồ sơ cá nhân, ảnh đại diện (base64) và tùy chọn hiển thị (theme/tiền tệ)
  updateProfile: (payload) => api.put('/auth/profile', payload),
  updateAvatar: (payload) => api.put('/auth/avatar', payload),
  updatePreferences: (payload) => api.put('/auth/preferences', payload),

  // Nhóm bảo mật: đổi mật khẩu, đăng xuất mọi thiết bị và xóa vĩnh viễn tài khoản
  changePassword: (payload) => api.put('/auth/password', payload),
  logoutAll: () => api.post('/auth/logout-all'),
  // Axios `delete` cần truyền body qua khóa `data` trong config
  deleteAccount: (payload) => api.delete('/auth/account', { data: payload }),
}
