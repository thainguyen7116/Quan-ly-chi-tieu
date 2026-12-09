import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeSlash, CircleNotch } from '@phosphor-icons/react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'

export default function Register() {
  const { user, register } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to="/" replace />

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (password.length < 6) {
      return toast.error('Mật khẩu phải có ít nhất 6 ký tự')
    }
    if (password !== confirmPassword) {
      return toast.error('Mật khẩu nhập lại không khớp')
    }

    setSubmitting(true)
    try {
      await register(fullName, email, password)
      toast.success('Tạo tài khoản thành công')
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đăng ký thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Tạo tài khoản"
      subtitle="Sẵn sàng 2 ví mặc định (Tiền mặt & Ngân hàng)"
      footer={
        <p className="text-center text-sm text-stone-600">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-semibold text-[#146C43] hover:underline">
            Đăng nhập
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
            Họ và tên
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14181F]/10 focus:border-[#14181F] transition"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14181F]/10 focus:border-[#14181F] transition"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
            Mật khẩu (tối thiểu 6 ký tự)
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 px-3.5 pr-11 rounded-xl border border-stone-200 bg-stone-50/50 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14181F]/10 focus:border-[#14181F] transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
            >
              {showPassword ? <EyeSlash className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
            Nhập lại mật khẩu
          </label>
          <input
            type={showPassword ? 'text' : 'password'}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full h-11 px-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14181F]/10 focus:border-[#14181F] transition"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-xl bg-[#14181F] hover:bg-[#252B37] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
        >
          {submitting && <CircleNotch className="w-4 h-4 animate-spin" />}
          {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký'}
        </button>
      </form>
    </AuthShell>
  )
}
