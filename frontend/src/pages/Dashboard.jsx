import { useState, useEffect } from 'react'
import { getExpenses, addExpense } from '../services/api'
import './Dashboard.css'

export default function Dashboard() {
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadExpenses()
  }, []) // mảng rỗng = chỉ chạy 1 lần khi component vừa hiện lên

  async function loadExpenses() {
    try {
      const data = await getExpenses()
      setExpenses(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const total = expenses.reduce((sum, item) => sum + item.amount, 0)

  if (loading) return <p>Đang tải...</p>

  return (
    <div className="dashboard">
      <div className="summary-card">
        <span className="summary-label">Tổng chi tháng này</span>
        <span className="summary-amount">{total.toLocaleString('vi-VN')}đ</span>
      </div>

      <ul className="expense-list">
        {expenses.map((item) => (
          <li key={item.id} className="expense-row">
            <div>
              <div className="expense-note">{item.note}</div>
              <div className="expense-category">{item.date}</div>
            </div>
            <div className="expense-amount">{item.amount.toLocaleString('vi-VN')}đ</div>
          </li>
        ))}
      </ul>
    </div>
  )
}