import api from './api'

export const budgetService = {
  getAll: async (month, year) => {
    const res = await api.get('/budgets', { params: { month, year } })
    return res.data.data
  },
  create: async (data) => {
    const res = await api.post('/budgets', data)
    return res.data.data
  },
  update: async (id, data) => {
    const res = await api.put(`/budgets/${id}`, data)
    return res.data.data
  },
  remove: async (id) => {
    const res = await api.delete(`/budgets/${id}`)
    return res.data
  },
}