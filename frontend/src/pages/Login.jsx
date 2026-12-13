/**
 * ============================================================================
 * Login.jsx — Trang Đăng nhập (Route `/login`)
 * ============================================================================
 * Luồng hoạt động:
 *  - Nếu `user` đã tồn tại trong AuthContext -> chuyển thẳng vào `/` (Tổng quan).
 *  - Khi submit form -> gọi `login(email, password)` của AuthContext -> backend
 *    kiểm tra tài khoản (và từ chối nếu đang bị khóa) -> trả JWT + user -> vào `/`.
 */

import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Smartphone } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { usePwaInstall } from '../hooks/usePwaInstall'
import AuthShell from '../components/AuthShell'
import InstallAppModal from '../components/InstallAppModal'
import { EyeGlyph } from '../components/ui/RevealableMoney'

export default function Login() {
  // ==========================================================================
  // CONTEXT & STATE FORM ĐĂNG NHẬP
  // ==========================================================================

  // Lấy thông tin user hiện tại, hàm login và trạng thái cài đặt PWA
  const { user, login } = useAuth()
  const { isStandalone } = usePwaInstall()
  const navigate = useNavigate()

  // Giá trị ô nhập email, mật khẩu, cờ hiện/ẩn mật khẩu, hộp thoại cài App và trạng thái đang gửi yêu cầu
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showInstallModal, setShowInstallModal] = useState(false)

  // Nếu người dùng đã đăng nhập sẵn -> điều hướng ngay vào trang Tổng quan (không cho vào lại /login)
  if (user) return <Navigate to="/" replace />

  // ==========================================================================
  // HÀM XỬ LÝ ĐĂNG NHẬP
  // ==========================================================================

  // Gửi thông tin email & mật khẩu qua AuthContext.login -> lưu JWT + user -> điều hướng vào `/`
  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await login(email, password)
      toast.success('Đăng nhập thành công')
      navigate('/', { replace: true })
    } catch (err) {
      // Hiển thị lỗi chi tiết từ server (sai thông tin, tài khoản bị khóa, v.v.)
      toast.error(err.response?.data?.message || 'Đăng nhập thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <AuthShell
      title="Đăng nhập"
      subtitle="Truy cập sổ thu chi cá nhân của bạn"
      footer={
        /* Liên kết đăng ký và nút mở hướng dẫn cài ứng dụng ra màn hình chính (ẩn khi đã mở bằng App) */
        <div className="space-y-3 text-center">
          <p className="text-sm text-[#5E746C] dark:text-[#93ABA1]">
            Chưa có tài khoản?{' '}
            <Link to="/register" className="font-bold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
              Đăng ký ngay
            </Link>
          </p>
          {!isStandalone && (
            <button
              type="button"
              onClick={() => setShowInstallModal(true)}
              className="w-full py-2.5 px-3 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-[#F6F9F8] dark:bg-[#192622] hover:bg-[#EAF3F0] dark:hover:bg-[#1F352E] text-xs font-semibold text-[#236350] dark:text-[#6EE7B7] inline-flex items-center justify-center gap-1.5 transition"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Cài đặt thành ứng dụng trên điện thoại / máy tính
            </button>
          )}
          <Link
            to="/guide"
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7] transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Lần đầu sử dụng? Xem hướng dẫn kèm hình ảnh
          </Link>
        </div>
      }
    >
      {/* Form nhập Email & Mật khẩu */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Ô nhập Email */}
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

        {/* Ô nhập Mật khẩu kèm liên kết Quên mật khẩu & nút con mắt ẩn/hiện */}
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

        {/* Nút gửi yêu cầu đăng nhập */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-xl bg-[#2D7A63] hover:bg-[#236350] disabled:opacity-60 text-white text-[15px] font-bold transition shadow-sm"
        >
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>

      {/* Hộp thoại cài đặt ứng dụng PWA (1 chạm Android/PC hoặc 3 bước Safari iOS) */}
      <InstallAppModal isOpen={showInstallModal} onClose={() => setShowInstallModal(false)} />
    </AuthShell>
  )
}
