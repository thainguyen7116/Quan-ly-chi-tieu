/**
 * ============================================================================
 * Register.jsx — Trang Đăng ký tài khoản xác thực email 3 bước (Route `/register`)
 * ============================================================================
 * Luồng 3 bước nối tiếp với `backend/routes/auth.js`:
 *  - Bước 1 (`step = 1`): Nhập Họ tên + Email -> gọi `sendRegisterOtp`.
 *    Backend kiểm tra email chưa trùng, xác minh hộp thư tồn tại (DNS MX + SMTP)
 *    rồi gửi mã OTP 6 số tới email người dùng.
 *  - Bước 2 (`step = 2`): Nhập 6 chữ số OTP (hỗ trợ dán cả chuỗi 6 số, tự chuyển ô,
 *    đếm ngược 60s gửi lại) -> gọi `verifyRegisterOtp` -> nhận `register_token` ngắn hạn.
 *  - Bước 3 (`step = 3`): Tạo mật khẩu & nhập lại -> gọi `completeRegister(registerToken, password)`
 *    của AuthContext để tạo tài khoản, khởi tạo ví/danh mục mặc định và tự động đăng nhập.
 */

import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { authService } from '../services/authService'
import AuthShell from '../components/AuthShell'
import { EyeGlyph } from '../components/ui/RevealableMoney'

export default function Register() {
  // ==========================================================================
  // CONTEXT, STATE & REF CHO LUỒNG ĐĂNG KÝ 3 BƯỚC
  // ==========================================================================

  // Lấy thông tin đăng nhập hiện tại và hàm hoàn tất đăng ký từ AuthContext
  const { user, completeRegister } = useAuth()
  const navigate = useNavigate()

  // Bước hiện tại trong luồng đăng ký:
  // step 1: Họ tên & Email (kiểm tra tồn tại + gửi OTP)
  // step 2: Nhập & xác thực mã OTP 6 số
  // step 3: Nhập mật khẩu & nhập lại mật khẩu -> hoàn tất tạo tài khoản
  const [step, setStep] = useState(1)
  // Dữ liệu bước 1: họ tên và địa chỉ email đăng ký
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  // Dữ liệu bước 2: mảng 6 ô chữ số OTP và token tạm do backend cấp sau khi xác thực OTP thành công
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [registerToken, setRegisterToken] = useState('')
  // Dữ liệu bước 3: mật khẩu mới, mật khẩu xác nhận và cờ hiện/ẩn mật khẩu
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  // Bộ đếm ngược (giây) chặn bấm "Gửi lại mã" liên tục và cờ khóa nút khi đang gọi API
  const [countdown, setCountdown] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  // Mảng ref trỏ tới 6 ô OTP để tự động chuyển focus, và ref trỏ tới ô mật khẩu ở bước 3
  const otpRefs = useRef([])
  const passwordRef = useRef(null)

  // ==========================================================================
  // EFFECT ĐẾM NGƯỢC THỜI GIAN GỬI LẠI MÃ OTP
  // ==========================================================================

  // Giảm dần countdown mỗi 1 giây cho đến khi về 0 và tự dọn timer khi kết thúc hoặc unmount
  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  // Nếu người dùng đã đăng nhập -> chuyển thẳng vào trang Tổng quan
  if (user) return <Navigate to="/" replace />

  // ==========================================================================
  // HÀM XỬ LÝ TỪNG BƯỚC (GỬI OTP -> NHẬP 6 Ô -> XÁC THỰC -> TẠO TÀI KHOẢN)
  // ==========================================================================

  // Bước 1 (và nút Gửi lại mã ở Bước 2): kiểm tra họ tên/email -> gọi API gửi mã OTP 6 số
  const handleSendOtp = async (e) => {
    e?.preventDefault()
    if (fullName.trim().length < 2) {
      return toast.error('Họ tên phải có ít nhất 2 ký tự')
    }
    if (!email.trim()) {
      return toast.error('Vui lòng nhập địa chỉ email')
    }

    setSubmitting(true)
    try {
      const res = await authService.sendRegisterOtp({
        full_name: fullName.trim(),
        email: email.trim(),
      })
      toast.success(res.data?.message || 'Đã gửi mã xác thực 6 số về email của bạn')
      // Xóa token/OTP cũ, chuyển sang bước 2, bắt đầu đếm ngược 60s và focus vào ô OTP đầu tiên
      setRegisterToken('')
      setOtpDigits(['', '', '', '', '', ''])
      setStep(2)
      setCountdown(60)
      setTimeout(() => otpRefs.current[0]?.focus(), 50)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi mã xác thực email')
    } finally {
      setSubmitting(false)
    }
  }

  // Xử lý nhập từng ô OTP: lọc chỉ giữ chữ số, hỗ trợ dán cả 6 số 1 lúc và tự focus sang ô kế tiếp
  const handleOtpChange = (index, rawVal) => {
    // Loại bỏ mọi ký tự không phải số (chữ cái, khoảng trắng, ký hiệu)
    const clean = rawVal.replace(/\D/g, '')
    // Trường hợp người dùng xóa nội dung ô hiện tại
    if (!clean) {
      const next = [...otpDigits]
      next[index] = ''
      setOtpDigits(next)
      return
    }

    // Trường hợp người dùng dán (paste) hoặc tự động điền (autofill) nhiều chữ số cùng lúc
    if (clean.length > 1) {
      const next = ['', '', '', '', '', '']
      for (let i = 0; i < Math.min(6, clean.length); i++) {
        next[i] = clean[i]
      }
      setOtpDigits(next)
      // Đưa con trỏ tới ô cuối cùng vừa điền (tối đa ô index 5)
      otpRefs.current[Math.min(5, clean.length - 1)]?.focus()
      return
    }

    // Trường hợp gõ 1 chữ số bình thường -> lưu vào ô hiện tại và tự nhảy sang ô kế tiếp
    const next = [...otpDigits]
    next[index] = clean[0]
    setOtpDigits(next)
    if (index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  // Hỗ trợ phím Backspace: nếu ô hiện tại đang rỗng thì lùi con trỏ về ô liền trước
  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  // Bước 2: ghép 6 ô OTP -> gửi API xác thực -> nhận register_token và chuyển sang Bước 3 đặt mật khẩu
  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    const otp = otpDigits.join('')
    if (otp.length !== 6) {
      return toast.error('Vui lòng nhập đủ 6 chữ số xác thực')
    }

    setSubmitting(true)
    try {
      const res = await authService.verifyRegisterOtp({
        email: email.trim(),
        otp,
      })
      // Lưu register_token dùng để xác nhận hoàn tất đăng ký ở bước 3
      setRegisterToken(res.data.register_token)
      setPassword('')
      setConfirmPassword('')
      setStep(3)
      toast.success('Xác thực email thành công')
      // Tự động focus vào ô nhập mật khẩu sau khi render bước 3
      setTimeout(() => passwordRef.current?.focus(), 50)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Mã xác thực không chính xác')
    } finally {
      setSubmitting(false)
    }
  }

  // Bước 3: kiểm tra mật khẩu khớp & đủ 6 ký tự -> gọi completeRegister để tạo user và tự đăng nhập
  const handleCompleteRegister = async (e) => {
    e.preventDefault()
    if (password.length < 6) {
      return toast.error('Mật khẩu phải có ít nhất 6 ký tự')
    }
    if (password !== confirmPassword) {
      return toast.error('Mật khẩu nhập lại không khớp')
    }

    setSubmitting(true)
    try {
      await completeRegister(registerToken, password)
      toast.success('Tạo tài khoản thành công')
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đăng ký thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  // ==========================================================================
  // DỮ LIỆU TÍNH TOÁN (TIÊU ĐỀ & PHỤ ĐỀ THEO TỪNG BƯỚC)
  // ==========================================================================

  const title = step === 1 ? 'Tạo tài khoản' : step === 2 ? 'Xác thực email' : 'Thiết lập mật khẩu'
  const subtitle =
    step === 1
      ? 'Nhập họ tên và email đang sử dụng để nhận mã xác thực'
      : step === 2
      ? 'Nhập mã OTP 6 số gửi tới hộp thư của bạn'
      : 'Tạo mật khẩu để hoàn tất đăng ký tài khoản'

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <AuthShell
      title={title}
      subtitle={subtitle}
      footer={
        /* Liên kết quay lại trang đăng nhập nếu đã có tài khoản */
        <p className="text-center text-sm text-[#5E746C] dark:text-[#93ABA1]">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-bold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
            Đăng nhập
          </Link>
        </p>
      }
    >
      {/* BƯỚC 1: Form nhập Họ tên & Email để kiểm tra hợp lệ và gửi mã OTP */}
      {step === 1 && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Họ và tên
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-[15px] text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:ring-2 focus:ring-[#2D7A63]/20 focus:border-[#2D7A63] transition"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Email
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
            {submitting ? 'Đang kiểm tra & gửi mã...' : 'Tiếp tục'}
          </button>
        </form>
      )}

      {/* BƯỚC 2: Form nhập 6 ô mã OTP kèm bộ đếm ngược gửi lại và nút quay lại sửa email */}
      {step === 2 && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {/* Thông báo địa chỉ email vừa nhận mã OTP */}
          <div className="p-3 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#236350] dark:text-[#8AE5C5]">
            Mã OTP 6 số đã gửi tới <strong>{email}</strong> (kiểm tra thêm mục Thư rác nếu chưa thấy).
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
                onClick={handleSendOtp}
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

          {/* Nút xác thực mã OTP (chỉ bật khi đã điền đủ 6 chữ số) */}
          <button
            type="submit"
            disabled={submitting || otpDigits.join('').length !== 6}
            className="w-full h-11 rounded-xl bg-[#2D7A63] hover:bg-[#236350] disabled:opacity-60 text-white text-[15px] font-bold transition shadow-sm"
          >
            {submitting ? 'Đang xác thực...' : 'Xác thực mã OTP'}
          </button>

          {/* Nút quay lại bước 1 để đổi địa chỉ email và xóa trắng OTP/token tạm */}
          <button
            type="button"
            onClick={() => {
              setStep(1)
              setOtpDigits(['', '', '', '', '', ''])
              setRegisterToken('')
            }}
            className="w-full py-2 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]"
          >
            Quay lại sửa email
          </button>
        </form>
      )}

      {/* BƯỚC 3: Form thiết lập mật khẩu & xác nhận để hoàn tất tạo tài khoản */}
      {step === 3 && (
        <form onSubmit={handleCompleteRegister} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#236350] dark:text-[#8AE5C5]">
            Đã xác thực email <strong>{email}</strong>. Tạo mật khẩu để hoàn tất đăng ký.
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#2B3E37] dark:text-[#CBE0D8] mb-1.5">
              Mật khẩu (tối thiểu 6 ký tự)
            </label>
            <div className="relative">
              <input
                ref={passwordRef}
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
              Nhập lại mật khẩu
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
            {submitting ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
