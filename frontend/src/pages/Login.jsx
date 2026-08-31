import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../services/api'
import './Login.css'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    try {
      const data = await login(email, password)
      localStorage.setItem('token', data.token)
      navigate('/dashboard') // chuyển trang bằng code, không cần bấm link
    } catch (err) {
      setError('Email hoặc mật khẩu không đúng')
    }
  }

  return (
    <div className="login-page">
      <form className="login-ticket" onSubmit={handleSubmit}>
        <h1>Sổ chi tiêu</h1>
        <p className="subtitle">Đăng nhập để tiếp tục</p>

        {error && <p className="error-text">{error}</p>}

        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

        <label>Mật khẩu</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

        <button type="submit">Đăng nhập</button>
      </form>
    </div>
  )
}