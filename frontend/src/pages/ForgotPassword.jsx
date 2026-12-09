import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, KeyRound, Loader2, CheckCircle2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { authService } from '../services/authService'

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
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-slate-50">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center mb-3">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Quên mật khẩu</h1>
          <p className="text-sm text-slate-500 mt-1">
            Nhập email tài khoản để nhận liên kết đặt lại mật khẩu
          </p>
        </div>

        {sentMessage ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{sentMessage}</p>
                <p className="text-xs text-teal-700">
                  Liên kết có hiệu lực trong 15 phút. Hãy kiểm tra cả hộp thư rác (Spam) nếu chưa thấy.
                </p>
              </div>
            </div>

            {devResetUrl && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                <p className="font-semibold">Chế độ chạy thử cục bộ (chưa cấu hình gửi mail):</p>
                <a
                  href={devResetUrl}
                  className="block font-medium text-teal-700 underline break-all"
                >
                  Bấm vào đây để đặt lại mật khẩu ngay
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSentMessage('')
                setDevResetUrl('')
              }}
              className="w-full h-11 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            >
              Gửi lại với email khác
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Đang gửi...' : 'Gửi liên kết đặt lại'}
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại đăng nhập
          </Link>
        </div>
      </div>
    </div>
  )
}
