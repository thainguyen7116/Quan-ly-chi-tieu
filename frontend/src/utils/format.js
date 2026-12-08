export function formatVND(amount) {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('vi-VN').format(num) + ' đ'
}

export function getTodayISO() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDateHeader(dateStr) {
  const today = getTodayISO()
  const yesterdayDate = new Date()
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`

  const [y, m, d] = dateStr.split('-')
  const formatted = `${d}/${m}/${y}`

  if (dateStr === today) return `Hôm nay, ${formatted}`
  if (dateStr === yesterday) return `Hôm qua, ${formatted}`
  return formatted
}