import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { authService } from '../services/authService'
import AuthShell from '../components/AuthShell'
import { EyeGlyph } from '../components/ui/RevealableMoney'

export default function ForgotPassword() {
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [email, setEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [countdown, setCountdown] = useState(0)

  const otpRefs = useRef([])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  const requestOtp = async (e) => {
    e?.preventDefault()
    if (!email.trim()) {
      return toast.error('Vui lòng nhập địa chỉ email')
    }

    setSubmitting(true)
    try {
      const res = await authService.forgotPassword({ email: email.trim() })
      toast.success(res.data.message || 'Đã gửi mã OTP 6 số về Gmail của bạn')
      setStep(2)
      setCountdown(60)
      setTimeout(() => otpRefs.current[0]?.focus(), 50)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi mã OTP lúc này')
    } finally {
      setSubmitting(false)
    }
  }

  const handleOtpChange = (index, rawVal) => {
    const clean = rawVal.replace(/\D/g, '')
    if (!clean) {
      const next = [...otpDigits]
      next[index] = ''
      setOtpDigits(next)
      return
    }

    if (clean.length > 1) {
      const next = ['', '', '', '', '', '']
      for (let i = 0; i < Math.min(6, clean.length); i++) {
        next[i] = clean[i]
      }
      setOtpDigits(next)
      otpRefs.current[Math.min(5, clean.length - 1)]?.focus()
      return
    }

    const next = [...otpDigits]
    next[index] = clean[0]
    setOtpDigits(next)
    if (index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    const otp = otpDigits.join('')
    if (otp.length !== 6) {
      return toast.error('Vui lòng nhập đủ 6 chữ số OTP')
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
        email: email.trim(),
        otp,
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
      title="Khôi phục mật khẩu"
      subtitle={
        step === 1
          ? 'Nhập email đăng ký tài khoản để nhận mã xác thực 6 số'
          : 'Nhập mã OTP 6 số và tạo mật khẩu mới'
      }
      footer={
        <div className="text-center">
          <Link to="/login" className="text-sm font-semibold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
            ← Quay lại đăng nhập
          </Link>
        </div>
      }
    >
      {step === 1 ? (
        <form onSubmit={requestOtp} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Email đăng ký
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[15px] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/20 focus:border-[#2D7A63] transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#2D7A63] hover:bg-[#236350] disabled:opacity-60 text-white text-[15px] font-bold transition shadow-sm"
          >
            {submitting ? 'Đang gửi mã OTP...' : 'Gửi mã OTP 6 số'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#236350] dark:text-[#8AE5C5]">
            Mã OTP 6 số đã được gửi tới hộp thư <strong>{email}</strong> (kiểm tra cả mục Thư rác / Spam nếu chưa thấy).
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8]">Mã OTP 6 số</label>
              <button
                type="button"
                disabled={countdown > 0 || submitting}
                onClick={requestOtp}
                className="text-xs font-semibold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline disabled:text-[#8CA098] disabled:no-underline"
              >
                {countdown > 0 ? `Gửi lại sau ${countdown}s` : 'Gửi lại mã'}
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  className="h-12 w-full text-center text-lg font-bold rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/25 focus:border-[#2D7A63] tabular-nums"
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-11 px-3.5 pr-11 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[15px] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/20 focus:border-[#2D7A63] transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B8279] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7]"
              >
                <EyeGlyph open={showPassword} className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Nhập lại mật khẩu mới
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[15px] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/20 focus:border-[#2D7A63] transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#2D7A63] hover:bg-[#236350] disabled:opacity-60 text-white text-[15px] font-bold transition shadow-sm"
          >
            {submitting ? 'Đang xác nhận...' : 'Xác nhận đặt lại mật khẩu'}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep(1)
              setOtpDigits(['', '', '', '', '', ''])
            }}
            className="w-full py-2 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]"
          >
            Đổi email khác
          </button>
        </form>
      )}
    </AuthShell>
  )
}
