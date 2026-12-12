/**
 * ============================================================================
 * ForgotPassword.jsx — Trang Khôi phục mật khẩu bằng OTP 3 bước (Route `/forgot-password`)
 * ============================================================================
 * Luồng 3 bước (mật khẩu mới chỉ hiện sau khi đã xác thực đúng OTP):
 *  - Bước 1 (`step = 1`): Nhập email đăng ký -> gọi `authService.forgotPassword` gửi OTP 6 số.
 *  - Bước 2 (`step = 2`): Nhập mã OTP 6 số (hỗ trợ dán chuỗi & đếm ngược 60s gửi lại) ->
 *    gọi `authService.verifyOtp` -> backend kiểm tra OTP và trả `reset_token` dùng 1 lần.
 *  - Bước 3 (`step = 3`): Nhập mật khẩu mới + xác nhận -> gọi `authService.resetPassword`
 *    kèm `reset_token` -> cập nhật mật khẩu, tăng `token_version` (đá phiên cũ) và về `/login`.
 */

import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { authService } from '../services/authService'
import AuthShell from '../components/AuthShell'
import { EyeGlyph } from '../components/ui/RevealableMoney'

export default function ForgotPassword() {
  // ==========================================================================
  // STATE & REF CHO LUỒNG KHÔI PHỤC MẬT KHẨU 3 BƯỚC
  // ==========================================================================

  const navigate = useNavigate()

  // Bước hiện tại: step 1 (nhập email) -> step 2 (nhập & xác thực OTP) -> step 3 (nhập mật khẩu mới)
  const [step, setStep] = useState(1)
  // Email đăng ký cần khôi phục mật khẩu
  const [email, setEmail] = useState('')
  // Mảng 6 ô chữ số OTP và token khôi phục dùng 1 lần do backend trả về sau khi xác thực OTP
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [resetToken, setResetToken] = useState('')
  // Mật khẩu mới, mật khẩu nhập lại và cờ bật/tắt hiện mật khẩu
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  // Cờ khóa nút khi đang gọi API và bộ đếm ngược 60s cho nút gửi lại mã OTP
  const [submitting, setSubmitting] = useState(false)
  const [countdown, setCountdown] = useState(0)

  // Mảng ref trỏ tới 6 ô OTP và ref trỏ tới ô mật khẩu mới để tự động focus khi chuyển bước
  const otpRefs = useRef([])
  const newPasswordRef = useRef(null)

  // ==========================================================================
  // EFFECT ĐẾM NGƯỢC THỜI GIAN GỬI LẠI MÃ OTP
  // ==========================================================================

  // Giảm countdown mỗi 1 giây cho tới 0 và dọn interval khi unmount/hoàn tất
  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  // ==========================================================================
  // HÀM XỬ LÝ TỪNG BƯỚC (GỬI OTP -> NHẬP 6 Ô -> XÁC THỰC -> ĐẶT LẠI MẬT KHẨU)
  // ==========================================================================

  // Bước 1 (và nút Gửi lại mã ở Bước 2): gửi yêu cầu cấp mã OTP 6 số về email đăng ký
  const requestOtp = async (e) => {
    e?.preventDefault()
    if (!email.trim()) {
      return toast.error('Vui lòng nhập địa chỉ email')
    }

    setSubmitting(true)
    try {
      const res = await authService.forgotPassword({ email: email.trim() })
      toast.success(res.data.message || 'Đã gửi mã OTP 6 số về email của bạn')
      // Xóa token/OTP cũ, chuyển sang bước 2, đặt đếm ngược 60s và focus ô OTP đầu tiên
      setResetToken('')
      setOtpDigits(['', '', '', '', '', ''])
      setStep(2)
      setCountdown(60)
      setTimeout(() => otpRefs.current[0]?.focus(), 50)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi mã OTP lúc này')
    } finally {
      setSubmitting(false)
    }
  }

  // Xử lý nhập từng ô OTP: chỉ nhận chữ số, hỗ trợ dán cả 6 số và tự nhảy focus sang ô kế tiếp
  const handleOtpChange = (index, rawVal) => {
    // Lọc bỏ mọi ký tự không phải số
    const clean = rawVal.replace(/\D/g, '')
    // Trường hợp người dùng xóa nội dung ô hiện tại
    if (!clean) {
      const next = [...otpDigits]
      next[index] = ''
      setOtpDigits(next)
      return
    }

    // Trường hợp dán (paste) hoặc autofill nhiều chữ số cùng lúc -> rải lần lượt vào 6 ô
    if (clean.length > 1) {
      const next = ['', '', '', '', '', '']
      for (let i = 0; i < Math.min(6, clean.length); i++) {
        next[i] = clean[i]
      }
      setOtpDigits(next)
      otpRefs.current[Math.min(5, clean.length - 1)]?.focus()
      return
    }

    // Trường hợp gõ 1 chữ số -> cập nhật ô hiện tại và tự chuyển con trỏ sang ô tiếp theo
    const next = [...otpDigits]
    next[index] = clean[0]
    setOtpDigits(next)
    if (index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  // Hỗ trợ nhấn Backspace ở ô trống để quay ngược focus về ô OTP đứng trước
  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  // Bước 2: kiểm tra đủ 6 số -> gọi API xác thực OTP -> lưu reset_token và mở Bước 3
  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    const otp = otpDigits.join('')
    if (otp.length !== 6) {
      return toast.error('Vui lòng nhập đủ 6 chữ số OTP')
    }

    setSubmitting(true)
    try {
      const res = await authService.verifyOtp({ email: email.trim(), otp })
      // Lưu reset_token một lần do backend cấp để dùng cho bước cập nhật mật khẩu
      setResetToken(res.data.reset_token)
      setNewPassword('')
      setConfirmPassword('')
      setStep(3)
      toast.success('Xác thực mã OTP thành công')
      setTimeout(() => newPasswordRef.current?.focus(), 50)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Mã OTP không chính xác')
    } finally {
      setSubmitting(false)
    }
  }

  // Bước 3: kiểm tra mật khẩu mới & nhập lại -> gọi API đặt lại mật khẩu rồi điều hướng về `/login`
  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      return toast.error('Mật khẩu mới phải có ít nhất 6 ký tự')
    }
    if (newPassword !== confirmPassword) {
      return toast.error('Mật khẩu nhập lại không khớp')
    }

    setSubmitting(true)
    try {
      const res = await authService.resetPassword({
        reset_token: resetToken,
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

  // ==========================================================================
  // DỮ LIỆU TÍNH TOÁN (PHỤ ĐỀ ĐỘNG THEO TỪNG BƯỚC)
  // ==========================================================================

  const subtitle =
    step === 1
      ? 'Nhập email đăng ký để nhận mã xác thực 6 số'
      : step === 2
      ? 'Nhập mã OTP 6 số đã gửi về hộp thư của bạn'
      : 'Tạo mật khẩu mới cho tài khoản'

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <AuthShell
      title="Khôi phục mật khẩu"
      subtitle={subtitle}
      footer={
        /* Liên kết quay lại trang đăng nhập */
        <div className="text-center">
          <Link to="/login" className="text-sm font-semibold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
            ← Quay lại đăng nhập
          </Link>
        </div>
      }
    >
      {/* BƯỚC 1: Form nhập email đăng ký để nhận mã OTP 6 số */}
      {step === 1 && (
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
      )}

      {/* BƯỚC 2: Form nhập 6 ô OTP kèm đếm ngược gửi lại và nút đổi email khác */}
      {step === 2 && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {/* Thông báo hộp thư nhận mã OTP */}
          <div className="p-3 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#236350] dark:text-[#8AE5C5]">
            Mã OTP 6 số đã gửi tới <strong>{email}</strong> (kiểm tra thêm mục Thư rác / Spam nếu chưa thấy).
          </div>

          {/* 6 ô nhập từng chữ số OTP + nút Gửi lại mã theo countdown */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8]">
                Mã OTP 6 số
              </label>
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
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  className="h-12 w-full text-center text-lg font-bold rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/25 focus:border-[#2D7A63] tabular-nums"
                />
              ))}
            </div>
          </div>

          {/* Nút xác thực mã OTP (chỉ kích hoạt khi đã nhập đủ 6 chữ số) */}
          <button
            type="submit"
            disabled={submitting || otpDigits.join('').length !== 6}
            className="w-full h-11 rounded-xl bg-[#2D7A63] hover:bg-[#236350] disabled:opacity-60 text-white text-[15px] font-bold transition shadow-sm"
          >
            {submitting ? 'Đang xác thực...' : 'Xác thực mã OTP'}
          </button>

          {/* Nút quay lại bước 1 để nhập email khác và xóa dữ liệu OTP/token tạm */}
          <button
            type="button"
            onClick={() => {
              setStep(1)
              setOtpDigits(['', '', '', '', '', ''])
              setResetToken('')
            }}
            className="w-full py-2 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]"
          >
            Đổi email khác
          </button>
        </form>
      )}

      {/* BƯỚC 3: Form nhập & xác nhận mật khẩu mới (chỉ mở sau khi xác thực OTP hợp lệ) */}
      {step === 3 && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#236350] dark:text-[#8AE5C5]">
            Đã xác thực OTP cho <strong>{email}</strong>. Nhập mật khẩu mới bên dưới.
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <input
                ref={newPasswordRef}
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
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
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
            {submitting ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
