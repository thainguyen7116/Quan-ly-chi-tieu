import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeSlash, CircleNotch, ArrowLeft } from '@phosphor-icons/react'
import toast from 'react-hot-toast'
import { authService } from '../services/authService'
import AuthShell from '../components/AuthShell'

export default function ResetPassword() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!token) {
      return toast.error('Liên kết không hợp lệ hoặc bị thiếu mã xác nhận')
    }
    if (newPassword.length < 6) {
      return toast.error('Mật khẩu mới phải có ít nhất 6 ký tự')
    }
    if (newPassword !== confirmPassword) {
      return toast.error('Mật khẩu nhập lại không khớp')
    }

    setSubmitting(true)
    try {
      const res = await authService.resetPassword({
        token,
        new_password: newPassword,
      })
      toast.success(res.data.message || 'Đặt lại mật khẩu thành công')
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đặt lại mật khẩu thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Đặt lại mật khẩu"
      subtitle="Nhập mật khẩu mới cho tài khoản của bạn"
      footer={
        <div className="text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-[#14181F]"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại đăng nhập
          </Link>
        </div>
      }
    >
      {!token ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-4">
            Liên kết đặt lại mật khẩu không hợp lệ hoặc đã thiếu mã xác nhận.
          </p>
          <Link
            to="/forgot-password"
            className="inline-flex items-center justify-center w-full h-11 rounded-xl bg-[#14181F] hover:bg-[#252B37] text-white text-sm font-semibold transition"
          >
            Yêu cầu liên kết mới
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-11 px-3.5 pr-11 rounded-xl border border-stone-200 bg-stone-50/50 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14181F]/10 focus:border-[#14181F] transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                {showPassword ? <EyeSlash className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
              Nhập lại mật khẩu mới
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
            {submitting ? 'Đang cập nhật...' : 'Xác nhận mật khẩu mới'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
