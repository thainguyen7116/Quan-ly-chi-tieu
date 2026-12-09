import api from './api'

export const authService = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
  getMe: () => api.get('/auth/me'),
  updateProfile: (payload) => api.put('/auth/profile', payload),
  updatePreferences: (payload) => api.put('/auth/preferences', payload),
  changePassword: (payload) => api.put('/auth/password', payload),
  logoutAll: () => api.post('/auth/logout-all'),
  deleteAccount: (payload) => api.delete('/auth/account', { data: payload }),
}
