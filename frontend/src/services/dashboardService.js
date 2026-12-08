import api from './api'

export const dashboardService = {
  getSummary: async (month, year) => {
    const res = await api.get('/dashboard/summary', { params: { month, year } })
    return res.data.data
  },
  getTrends: async (months = 6) => {
    const res = await api.get('/dashboard/trends', { params: { months } })
    return res.data.data
  },
}