import { Link } from 'react-router-dom'

export default function Navbar() {
  return (
    <nav>
      <Link to="/">Đăng nhập</Link>
      {' | '}
      <Link to="/dashboard">Dashboard</Link>
    </nav>
  )
}