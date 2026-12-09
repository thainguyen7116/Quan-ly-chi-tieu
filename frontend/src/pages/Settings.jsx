import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  User,
  Lock,
  LogOut,
  Eye,
  EyeOff,
  Download,
  FileJson,
  Sliders,
  ShieldAlert,
  Smartphone,
  Tags,
  Wallet,
  ChevronRight,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { authService } from '../services/authService'
import { transactionService } from '../services/transactionService'

function triggerBlobDownload(blob, filename) {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export default function Settings() {
  const { user, logout, updateUser } = useAuth()
  const navigate = useNavigate()

  // Hồ sơ cá nhân
  const [fullName, setFullName] = useState(user?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  // Tùy chọn hiển thị & chu kỳ
  const [currency, setCurrency] = useState(user?.currency || 'VND')
  const [cycleStartDay, setCycleStartDay] = useState(user?.cycle_start_day ?? 1)
  const [hideBalance, setHideBalance] = useState(Boolean(user?.hide_balance))
  const [savingPrefs, setSavingPrefs] = useState(false)

  // Đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  // Phiên đăng nhập & Xuất dữ liệu
  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const [exporting, setExporting] = useState('')

  // Xóa tài khoản
  const [showDeleteForm, setShowDeleteForm] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  useEffect(() => {
    setFullName(user?.full_name || '')
    setCurrency(user?.currency || 'VND')
    setCycleStartDay(user?.cycle_start_day ?? 1)
    setHideBalance(Boolean(user?.hide_balance))
  }, [user])

  const handleUpdateProfile = async (e) => {
    e.preventDefault()
    if (fullName.trim().length < 2) {
      return toast.error('Họ tên phải có ít nhất 2 ký tự')
    }
    setSavingProfile(true)
    try {
      const res = await authService.updateProfile({ full_name: fullName.trim() })
      updateUser(res.data.data)
      toast.success('Đã cập nhật họ tên')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật thất bại')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePreferences = async (overrides = {}) => {
    setSavingPrefs(true)
    try {
      const payload = {
        currency: overrides.currency ?? currency,
        cycle_start_day: Number(overrides.cycle_start_day ?? cycleStartDay),
        hide_balance: overrides.hide_balance ?? hideBalance,
      }
      const res = await authService.updatePreferences(payload)
      updateUser(res.data.data)
      toast.success('Đã lưu tùy chọn')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không lưu được tùy chọn')
    } finally {
      setSavingPrefs(false)
    }
  }

  const handleToggleHideBalance = () => {
    const nextValue = !hideBalance
    setHideBalance(nextValue)
    handleSavePreferences({ hide_balance: nextValue })
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      return toast.error('Mật khẩu mới phải có ít nhất 6 ký tự')
    }
    if (newPassword !== confirmPassword) {
      return toast.error('Xác nhận mật khẩu mới chưa khớp')
    }
    setSavingPassword(true)
    try {
      const res = await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      if (res.data?.token) {
        localStorage.setItem('token', res.data.token)
      }
      toast.success('Đổi mật khẩu thành công')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đổi mật khẩu thất bại')
    } finally {
      setSavingPassword(false)
    }
  }

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true)
    try {
      const res = await authService.logoutAll()
      if (res.data?.token) {
        localStorage.setItem('token', res.data.token)
      }
      toast.success(res.data?.message || 'Đã đăng xuất khỏi các thiết bị khác')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setLoggingOutAll(false)
    }
  }

  const handleExport = async (mode) => {
    setExporting(mode)
    try {
      const now = new Date()
      const month = now.getMonth() + 1
      const year = now.getFullYear()
      let res
      let fallbackName

      if (mode === 'csv-month') {
        res = await transactionService.exportFile({ format: 'csv', month, year })
        fallbackName = `so-giao-dich-${year}-${String(month).padStart(2, '0')}.csv`
      } else if (mode === 'csv-all') {
        res = await transactionService.exportFile({ format: 'csv' })
        fallbackName = 'so-giao-dich-tat-ca.csv'
      } else {
        res = await transactionService.exportFile({ format: 'json' })
        fallbackName = `sao-luu-chi-tieu-${now.toISOString().slice(0, 10)}.json`
      }

      triggerBlobDownload(res.data, fallbackName)
      toast.success('Đã tải xuống tệp dữ liệu')
    } catch {
      toast.error('Không xuất được dữ liệu lúc này')
    } finally {
      setExporting('')
    }
  }

  const handleDeleteAccount = async (e) => {
    e.preventDefault()
    if (!deletePassword) {
      return toast.error('Vui lòng nhập mật khẩu để xác nhận')
    }
    setDeletingAccount(true)
    try {
      await authService.deleteAccount({ password: deletePassword })
      toast.success('Đã xóa tài khoản vĩnh viễn')
      logout()
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa tài khoản')
    } finally {
      setDeletingAccount(false)
    }
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Cài đặt</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Quản lý tài khoản, bảo mật, tùy chọn hiển thị và sao lưu dữ liệu
        </p>
      </div>

      {/* 1. Tùy chọn hiển thị & Chu kỳ */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-5">
        <div className="flex items-center gap-2 text-slate-800 font-semibold">
          <Sliders className="w-4 h-4 text-teal-600" />
          <h3>Tùy chọn sử dụng</h3>
        </div>

        {/* Ẩn số dư */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <p className="text-sm font-semibold text-slate-800">Chế độ ẩn số dư (Riêng tư)</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Ẩn số tiền trên Tổng quan và Ví tiền khi bạn mở ứng dụng ở nơi công cộng.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleHideBalance}
            disabled={savingPrefs}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
              hideBalance ? 'bg-[#146C43]' : 'bg-stone-200'
            }`}
            aria-label="Bật tắt chế độ ẩn số dư"
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                hideBalance ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Ngày bắt đầu chu kỳ lương + Đơn vị tiền tệ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
              Ngày bắt đầu chu kỳ lương (1 – 28)
            </label>
            <select
              value={cycleStartDay}
              onChange={(e) => setCycleStartDay(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                <option key={day} value={day}>
                  Ngày {day} hàng tháng
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
              Đơn vị tiền tệ
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            >
              <option value="VND">VND (₫)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSavePreferences()}
          disabled={savingPrefs}
          className="px-5 py-2.5 rounded-xl bg-[#14181F] hover:bg-[#252B37] text-white text-sm font-semibold transition disabled:opacity-50"
        >
          {savingPrefs ? 'Đang lưu...' : 'Lưu tùy chọn'}
        </button>
      </div>

      {/* 2. Hồ sơ & Đổi mật khẩu */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleUpdateProfile}
          className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4"
        >
          <div className="flex items-center gap-2 text-slate-800 font-semibold">
            <User className="w-4 h-4 text-teal-600" />
            <h3>Thông tin cá nhân</h3>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Email</label>
            <input
              type="email"
              value={user?.email || ''}
              disabled
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Họ và tên</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-[#14181F] hover:bg-[#252B37] text-white text-sm font-semibold transition disabled:opacity-50"
          >
            {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-800 font-semibold">
              <Lock className="w-4 h-4 text-teal-600" />
              <h3>Đổi mật khẩu</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPasswords ? 'Ẩn' : 'Hiện'}
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
              Mật khẩu hiện tại
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
              Mật khẩu mới
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
              Nhập lại mật khẩu mới
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition disabled:opacity-50"
          >
            {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </form>
      </div>

      {/* 3. Dữ liệu & Lối tắt quản lý */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
          <div className="flex items-center gap-2 text-slate-800 font-semibold">
            <Download className="w-4 h-4 text-teal-600" />
            <h3>Xuất & Sao lưu dữ liệu</h3>
          </div>
          <p className="text-xs text-slate-500">
            Tải về lịch sử thu chi dưới dạng file CSV (mở trực tiếp bằng Excel) hoặc sao lưu JSON.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport('csv-month')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-teal-600" />
              {exporting === 'csv-month' ? 'Đang xuất...' : 'Xuất CSV tháng này'}
            </button>

            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport('csv-all')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-teal-600" />
              {exporting === 'csv-all' ? 'Đang xuất...' : 'Xuất toàn bộ CSV'}
            </button>

            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport('json')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <FileJson className="w-3.5 h-3.5 text-slate-600" />
              {exporting === 'json' ? 'Đang tải...' : 'Sao lưu JSON'}
            </button>
          </div>
        </div>

        {/* Lối tắt cấu hình */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2">
          <h3 className="text-sm font-semibold text-slate-800 mb-2">Quản lý khác</h3>
          <Link
            to="/categories"
            className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 border border-slate-100 transition"
          >
            <div className="flex items-center gap-3">
              <Tags className="w-4 h-4 text-teal-600" />
              <div>
                <p className="text-sm font-medium text-slate-800">Danh mục thu chi</p>
                <p className="text-xs text-slate-500">Thêm, sửa hoặc xóa các danh mục cá nhân</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>

          <Link
            to="/wallets"
            className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 border border-slate-100 transition"
          >
            <div className="flex items-center gap-3">
              <Wallet className="w-4 h-4 text-teal-600" />
              <div>
                <p className="text-sm font-medium text-slate-800">Ví & Nguồn tiền</p>
                <p className="text-xs text-slate-500">Quản lý ví tiền mặt, ngân hàng và chuyển tiền</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>
        </div>
      </div>

      {/* 4. Phiên đăng nhập & Vùng nguy hiểm */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 divide-y divide-slate-100">
        <div className="pb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Smartphone className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-800">Đăng xuất khỏi các thiết bị khác</p>
              <p className="text-xs text-slate-500">
                Vô hiệu hóa toàn bộ phiên đăng nhập cũ ở trình duyệt/điện thoại khác, giữ nguyên máy này.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loggingOutAll}
            onClick={handleLogoutAllDevices}
            className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition disabled:opacity-50"
          >
            {loggingOutAll ? 'Đang xử lý...' : 'Đăng xuất thiết bị khác'}
          </button>
        </div>

        <div className="py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <LogOut className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-slate-800">Đăng xuất khỏi thiết bị này</p>
              <p className="text-xs text-slate-500">Xóa phiên đăng nhập hiện tại trên trình duyệt này.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Đăng xuất
          </button>
        </div>

        <div className="pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-red-600">Xóa tài khoản vĩnh viễn</p>
                <p className="text-xs text-slate-500">
                  Xóa toàn bộ ví, giao dịch, ngân sách và không thể khôi phục.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDeleteForm((v) => !v)
                setDeletePassword('')
              }}
              className="px-4 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {showDeleteForm ? 'Hủy' : 'Xóa tài khoản'}
            </button>
          </div>

          {showDeleteForm && (
            <form
              onSubmit={handleDeleteAccount}
              className="p-4 rounded-xl bg-red-50/70 border border-red-200 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại để xác nhận xóa..."
                className="flex-1 px-3 py-2 rounded-lg border border-red-200 bg-white text-sm focus:outline-none focus:border-red-500"
              />
              <button
                type="submit"
                disabled={deletingAccount}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition disabled:opacity-50 shrink-0"
              >
                {deletingAccount ? 'Đang xóa...' : 'Xác nhận xóa vĩnh viễn'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
