import api from './api'

export const walletService = {
  getAll: async () => {
    const res = await api.get('/wallets')
    return res.data.data
  },
  create: async (data) => {
    const res = await api.post('/wallets', data)
    return res.data.data
  },
  update: async (id, data) => {
    const res = await api.put(`/wallets/${id}`, data)
    return res.data.data
  },
  remove: async (id) => {
    const res = await api.delete(`/wallets/${id}`)
    return res.data
  },
  transfer: async (data) => {
    const res = await api.post('/wallets/transfer', data)
    return res.data
  },
}