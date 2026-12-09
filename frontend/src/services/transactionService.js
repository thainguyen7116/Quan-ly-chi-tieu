import api from './api'

export const transactionService = {
  getAll: async (params = {}) => {
    const res = await api.get('/transactions', { params })
    return res.data.data
  },
  create: async (data) => {
    const res = await api.post('/transactions', data)
    return res.data.data
  },
  update: async (id, data) => {
    const res = await api.put(`/transactions/${id}`, data)
    return res.data.data
  },
  remove: async (id) => {
    const res = await api.delete(`/transactions/${id}`)
    return res.data
  },
  exportFile: async ({ format = 'csv', month, year } = {}) => {
    const res = await api.get('/transactions/export', {
      params: {
        format,
        ...(month && year ? { month, year } : {}),
      },
      responseType: 'blob',
    })
    return res
  },
}