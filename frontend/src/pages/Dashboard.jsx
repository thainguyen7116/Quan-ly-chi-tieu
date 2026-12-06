import { CheckCircle2, LogOut, Wallet } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'

export default function Dashboard() {
  const { user, logout } = useAuth()

  const handleLogout = () => {
    logout()
    toast.success('Đã đăng xuất')
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-center justify-between bg-white rounded-2xl border border-slate-200 px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-[#0F2942] leading-tight">Quản Lý Chi Tiêu</h1>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Đăng xuất
          </button>
        </header>

        <main className="mt-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-bold text-[#0F2942]">
                Xin chào, {user?.full_name}!
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Luồng Đăng ký, Đăng nhập và bảo mật JWT của Nhiệm vụ 1 (Sprint 1) đã thông suốt.
                Hệ thống cũng đã tự động tạo 2 ví mặc định (Tiền mặt & Ngân hàng) trong cơ sở dữ liệu cho tài khoản của bạn.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}