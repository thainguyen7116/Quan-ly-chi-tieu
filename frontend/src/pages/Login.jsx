import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { EyeGlyph } from '../components/ui/RevealableMoney'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to="/" replace />

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await login(email, password)
      toast.success('Đăng nhập thành công')
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đăng nhập thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Đăng nhập"
      subtitle="Truy cập sổ thu chi cá nhân của bạn"
      footer={
        <p className="text-center text-sm text-[#5E746C] dark:text-[#93ABA1]">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-bold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
            Đăng ký ngay
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[15px] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/20 focus:border-[#2D7A63] transition"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8]">Mật khẩu</label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 px-3.5 pr-11 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[15px] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/20 focus:border-[#2D7A63] transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B8279] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7]"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              <EyeGlyph open={showPassword} className="w-5 h-5" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-xl bg-[#2D7A63] hover:bg-[#236350] disabled:opacity-60 text-white text-[15px] font-bold transition shadow-sm"
        >
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
    </AuthShell>
  )
}
