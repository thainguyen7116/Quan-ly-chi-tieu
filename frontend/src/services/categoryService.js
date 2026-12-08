import api from './api'

export const categoryService = {
  getAll: async (type) => {
    const res = await api.get('/categories', { params: type ? { type } : {} })
    return res.data.data
  },
  create: async (payload) => {
    const res = await api.post('/categories', payload)
    return res.data.data
  },
  remove: async (id) => {
    const res = await api.delete(`/categories/${id}`)
    return res.data
  },
}