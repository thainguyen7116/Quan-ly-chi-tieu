import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CircleNotch, CheckCircle } from '@phosphor-icons/react'
import toast from 'react-hot-toast'
import { authService } from '../services/authService'
import AuthShell from '../components/AuthShell'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sentMessage, setSentMessage] = useState('')
  const [devResetUrl, setDevResetUrl] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await authService.forgotPassword({ email })
      setSentMessage(res.data.message)
      setDevResetUrl(res.data.dev_reset_url || '')
      toast.success('Đã gửi yêu cầu đặt lại mật khẩu')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi yêu cầu lúc này')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Quên mật khẩu"
      subtitle="Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu"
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
      {sentMessage ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200/80 text-sm text-emerald-950 flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-[#146C43] shrink-0 mt-0.5" weight="duotone" />
            <div className="space-y-1.5">
              <p>{sentMessage}</p>
              <p className="text-xs text-emerald-800">
                Liên kết có hiệu lực trong 15 phút. Kiểm tra cả mục Spam nếu chưa thấy email.
              </p>
            </div>
          </div>

          {devResetUrl && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
              <p className="font-semibold">Môi trường local (chưa cấu hình gửi mail):</p>
              <a href={devResetUrl} className="block font-medium text-[#146C43] underline break-all">
                Mở liên kết đặt lại mật khẩu ngay
              </a>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSentMessage('')
              setDevResetUrl('')
            }}
            className="w-full h-11 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50 transition"
          >
            Gửi lại với email khác
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 uppercase tracking-wide mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="w-full h-11 px-3.5 rounded-xl border border-stone-200 bg-stone-50/50 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14181F]/10 focus:border-[#14181F] transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#14181F] hover:bg-[#252B37] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
          >
            {submitting && <CircleNotch className="w-4 h-4 animate-spin" />}
            {submitting ? 'Đang gửi...' : 'Gửi liên kết đặt lại'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
