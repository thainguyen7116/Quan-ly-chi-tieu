const API_URL = 'http://localhost:5000/api'

function getToken() {
  return localStorage.getItem('token')
}

export async function login(email, password) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw new Error('Đăng nhập thất bại')
  return res.json() // { token, email }
}

export async function getExpenses() {
  const res = await fetch(`${API_URL}/expenses`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  })
  if (!res.ok) throw new Error('Không lấy được dữ liệu')
  return res.json()
}

export async function addExpense(expense) {
  const res = await fetch(`${API_URL}/expenses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getToken()}`,
    },
    body: JSON.stringify(expense),
  })
  if (!res.ok) throw new Error('Thêm thất bại')
  return res.json()
}