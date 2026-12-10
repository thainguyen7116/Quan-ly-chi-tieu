import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Camera, Moon, Sun, Trash2, Check } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { authService } from '../services/authService'
import { EyeGlyph } from '../components/ui/RevealableMoney'
import UserAvatar from '../components/ui/UserAvatar'

const MAX_RAW_AVATAR_BYTES = 10 * 1024 * 1024 // 10MB
const AVATAR_OUTPUT_SIZE = 320

function processAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP...)'))
      return
    }
    if (file.size > MAX_RAW_AVATAR_BYTES) {
      reject(new Error('Ảnh quá lớn, vui lòng chọn ảnh dưới 10MB'))
      return
    }

    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height)
        const sx = ((img.naturalWidth || img.width) - side) / 2
        const sy = ((img.naturalHeight || img.height) - side) / 2

        const canvas = document.createElement('canvas')
        canvas.width = AVATAR_OUTPUT_SIZE
        canvas.height = AVATAR_OUTPUT_SIZE
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý hình ảnh'))
          return
        }

        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE)
        ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE)

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
        resolve(dataUrl)
      } catch {
        reject(new Error('Không thể xử lý ảnh đã chọn'))
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Không thể đọc tệp ảnh này, vui lòng thử ảnh khác'))
    }

    img.src = objectUrl
  })
}

export default function Settings() {
  const { user, logout, updateUser } = useAuth()
  const { theme, setThemeMode } = useTheme()
  const navigate = useNavigate()

  const fileInputRef = useRef(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const [fullName, setFullName] = useState(user?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currency, setCurrency] = useState(user?.currency || 'VND')
  const [cycleStartDay, setCycleStartDay] = useState(user?.cycle_start_day ?? 1)
  const [savingPrefs, setSavingPrefs] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const [showDeleteForm, setShowDeleteForm] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  useEffect(() => {
    setFullName(user?.full_name || '')
    setCurrency(user?.currency || 'VND')
    setCycleStartDay(user?.cycle_start_day ?? 1)
  }, [user])

  const handleOpenPhotoPicker = () => {
    if (uploadingAvatar) return
    fileInputRef.current?.click()
  }

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0]
    // Cho phép chọn lại cùng 1 ảnh nếu muốn
    e.target.value = ''
    if (!file) return

    setUploadingAvatar(true)
    try {
      const processedDataUrl = await processAvatarFile(file)
      const res = await authService.updateAvatar({ avatar: processedDataUrl })
      updateUser(res.data.data)
      toast.success(res.data?.message || 'Đã cập nhật ảnh đại diện')
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Cập nhật ảnh đại diện thất bại')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleRemoveAvatar = async () => {
    if (!user?.avatar || uploadingAvatar) return
    setUploadingAvatar(true)
    try {
      const res = await authService.updateAvatar({ avatar: null })
      updateUser(res.data.data)
      toast.success('Đã xóa ảnh đại diện')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa ảnh đại diện')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleSelectTheme = async (nextTheme) => {
    if (theme === nextTheme) return
    await setThemeMode(nextTheme)
    toast.success(nextTheme === 'dark' ? 'Đã chuyển sang chế độ tối' : 'Đã chuyển sang chế độ sáng')
  }

  const handleUpdateProfile = async (e) => {
    e.preventDefault()
    if (fullName.trim().length < 2) {
      return toast.error('Họ tên phải có ít nhất 2 ký tự')
    }
    setSavingProfile(true)
    try {
      const res = await authService.updateProfile({
        full_name: fullName.trim(),
      })
      updateUser(res.data.data)
      toast.success('Đã cập nhật thông tin cá nhân')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật thất bại')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePreferences = async () => {
    setSavingPrefs(true)
    try {
      const res = await authService.updatePreferences({
        currency,
        cycle_start_day: Number(cycleStartDay),
      })
      updateUser(res.data.data)
      toast.success('Đã lưu tùy chọn')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không lưu được tùy chọn')
    } finally {
      setSavingPrefs(false)
    }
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
      {/* Header trang Cài đặt */}
      <section className="ledger-card rounded-2xl px-6 py-5">
        <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Cài đặt tài khoản</h2>
        <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-1">
          Tùy chỉnh ảnh đại diện, giao diện sáng/tối và các thiết lập bảo mật cho tài khoản của bạn.
        </p>
      </section>

      {/* 1. Giao diện hiển thị (Light Mode / Dark Mode) */}
      <section className="ledger-card p-5 rounded-2xl space-y-4">
        <div className="pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC]">Giao diện hiển thị</h3>
            <p className="text-xs text-[#6B8074] dark:text-[#93ABA1] mt-0.5">
              Chọn chế độ sáng hoặc tối phù hợp với không gian làm việc của bạn
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]">
            Đang dùng: {theme === 'dark' ? 'Chế độ tối' : 'Chế độ sáng'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Light Mode */}
          <button
            type="button"
            onClick={() => handleSelectTheme('light')}
            className={`text-left p-4 rounded-xl border-2 transition flex items-center gap-3.5 ${
              theme === 'light'
                ? 'border-[#2D7A63] bg-[#EAF3F0]/60 dark:bg-[#183028]'
                : 'border-[#DCE7E2] dark:border-[#253630] bg-[#F9FBFA] dark:bg-[#101815] hover:border-[#9DC6B7] dark:hover:border-[#396354]'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-white border border-[#DCE7E2] text-amber-500 flex items-center justify-center shadow-xs shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">
                Chế độ sáng (Light Mode)
              </p>
              <p className="text-xs text-[#6B8074] dark:text-[#93ABA1] mt-0.5">
                Nền sáng dịu mắt, rõ ràng ban ngày
              </p>
            </div>
            {theme === 'light' && (
              <span className="w-6 h-6 rounded-full bg-[#2D7A63] text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>

          {/* Dark Mode */}
          <button
            type="button"
            onClick={() => handleSelectTheme('dark')}
            className={`text-left p-4 rounded-xl border-2 transition flex items-center gap-3.5 ${
              theme === 'dark'
                ? 'border-[#399B7E] bg-[#183028]'
                : 'border-[#DCE7E2] dark:border-[#253630] bg-[#F9FBFA] dark:bg-[#101815] hover:border-[#9DC6B7] dark:hover:border-[#396354]'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-[#101815] border border-[#253630] text-[#6EE7B7] flex items-center justify-center shadow-xs shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">
                Chế độ tối (Dark Mode)
              </p>
              <p className="text-xs text-[#6B8074] dark:text-[#93ABA1] mt-0.5">
                Giảm chói mắt khi sử dụng ban đêm
              </p>
            </div>
            {theme === 'dark' && (
              <span className="w-6 h-6 rounded-full bg-[#399B7E] text-white flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>
        </div>
      </section>

      {/* 2. Hồ sơ & Đổi mật khẩu */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleUpdateProfile} className="ledger-card p-5 rounded-2xl space-y-4">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC] pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            Thông tin cá nhân
          </h3>

          {/* Cập nhật ảnh đại diện từ kho ảnh của user */}
          <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630]">
            <div className="relative">
              <button
                type="button"
                onClick={handleOpenPhotoPicker}
                disabled={uploadingAvatar}
                title="Chọn ảnh đại diện từ kho ảnh"
                className="relative group rounded-full focus:outline-none focus:ring-2 focus:ring-[#2D7A63] focus:ring-offset-2 dark:focus:ring-offset-[#192622]"
              >
                <UserAvatar user={user} size="xl" />
                <span className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                  <Camera className="w-5 h-5" />
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#2D7A63] text-white border-2 border-white dark:border-[#192622] flex items-center justify-center shadow-sm">
                  <Camera className="w-3.5 h-3.5" />
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                className="hidden"
                aria-label="Chọn ảnh đại diện từ kho ảnh"
              />
            </div>

            <div className="flex-1 min-w-[180px] space-y-2">
              <div>
                <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Ảnh đại diện</p>
                <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">
                  Chọn ảnh từ kho ảnh trên thiết bị (JPG, PNG, WebP, tối đa 10MB).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenPhotoPicker}
                  disabled={uploadingAvatar}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2D7A63] hover:bg-[#236350] text-white text-xs font-bold transition disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {uploadingAvatar ? 'Đang tải ảnh...' : 'Chọn từ kho ảnh'}
                </button>
                {user?.avatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={uploadingAvatar}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#141E1B] hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-[#F06A6A] text-xs font-semibold transition disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa ảnh
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
              Email
            </label>
            <input
              type="email"
              value={user?.email || ''}
              disabled
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2EFE8] dark:border-[#253630] bg-[#F4F9F6] dark:bg-[#101815] text-sm text-[#6B8074] dark:text-[#7E968C]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
              Họ và tên
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#182920] dark:text-[#E7F0EC] focus:outline-none focus:border-[#10935A]"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition disabled:opacity-50"
          >
            {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="ledger-card p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC]">Đổi mật khẩu</h3>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="text-xs font-semibold text-[#5A7063] dark:text-[#93ABA1] hover:text-[#2D7A63] dark:hover:text-[#5CC9A7] flex items-center gap-1"
            >
              <EyeGlyph open={showPasswords} className="w-4 h-4" />
              {showPasswords ? 'Ẩn' : 'Hiện'}
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
              Mật khẩu hiện tại
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#182920] dark:text-[#E7F0EC] focus:outline-none focus:border-[#10935A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
              Mật khẩu mới
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#182920] dark:text-[#E7F0EC] focus:outline-none focus:border-[#10935A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
              Nhập lại mật khẩu mới
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#182920] dark:text-[#E7F0EC] focus:outline-none focus:border-[#10935A]"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="px-5 py-2.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition disabled:opacity-50"
          >
            {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
          </button>
        </form>
      </div>

      {/* 3. Chu kỳ tài chính & Lối tắt */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="ledger-card p-5 rounded-2xl space-y-4">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC] pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            Tùy chọn chu kỳ & tiền tệ
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
                Ngày bắt đầu chu kỳ lương
              </label>
              <select
                value={cycleStartDay}
                onChange={(e) => setCycleStartDay(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#182920] dark:text-[#E7F0EC] focus:outline-none focus:border-[#10935A]"
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                  <option key={day} value={day}>
                    Ngày {day} hàng tháng
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5A7063] dark:text-[#93ABA1] uppercase tracking-wider mb-1">
                Đơn vị tiền tệ
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#182920] dark:text-[#E7F0EC] focus:outline-none focus:border-[#10935A]"
              >
                <option value="VND">VND (₫)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSavePreferences}
            disabled={savingPrefs}
            className="px-5 py-2.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition disabled:opacity-50"
          >
            {savingPrefs ? 'Đang lưu...' : 'Lưu tùy chọn'}
          </button>
        </div>

        <div className="ledger-card p-5 rounded-2xl space-y-3">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC] pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            Quản lý nhanh
          </h3>

          <Link
            to="/categories"
            className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] hover:bg-[#E8F7EF] dark:hover:bg-[#1F352E] border border-[#DCECE3] dark:border-[#253630] transition"
          >
            <div>
              <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Danh mục thu chi</p>
              <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">Thêm, sửa hoặc xóa các danh mục cá nhân</p>
            </div>
            <span className="text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]">→</span>
          </Link>

          <Link
            to="/wallets"
            className="flex items-center justify-between p-3.5 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] hover:bg-[#E8F7EF] dark:hover:bg-[#1F352E] border border-[#DCECE3] dark:border-[#253630] transition"
          >
            <div>
              <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Ví & Nguồn tiền</p>
              <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">Quản lý tiền mặt, tài khoản ngân hàng và chuyển tiền</p>
            </div>
            <span className="text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]">→</span>
          </Link>
        </div>
      </div>

      {/* 4. Phiên đăng nhập & Xóa tài khoản */}
      <div className="ledger-card p-5 rounded-2xl divide-y divide-[#ECF4EF] dark:divide-[#1E2D28]">
        <div className="pb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Đăng xuất khỏi các thiết bị khác</p>
            <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">
              Vô hiệu hóa toàn bộ phiên đăng nhập cũ ở thiết bị khác, giữ nguyên máy này.
            </p>
          </div>
          <button
            type="button"
            disabled={loggingOutAll}
            onClick={handleLogoutAllDevices}
            className="px-4 py-2 rounded-xl border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] text-[#182920] dark:text-[#E7F0EC] text-xs font-bold transition disabled:opacity-50"
          >
            {loggingOutAll ? 'Đang xử lý...' : 'Đăng xuất thiết bị khác'}
          </button>
        </div>

        <div className="py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Đăng xuất khỏi thiết bị này</p>
            <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">Kết thúc phiên đăng nhập hiện tại trên trình duyệt này.</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-[#F06A6A] text-xs font-bold transition"
          >
            Đăng xuất
          </button>
        </div>

        <div className="pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-red-600 dark:text-[#F06A6A]">Xóa tài khoản vĩnh viễn</p>
              <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">
                Xóa toàn bộ ví, giao dịch, ngân sách và không thể khôi phục.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowDeleteForm((v) => !v)
                setDeletePassword('')
              }}
              className="px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold transition"
            >
              {showDeleteForm ? 'Hủy' : 'Xóa tài khoản'}
            </button>
          </div>

          {showDeleteForm && (
            <form
              onSubmit={handleDeleteAccount}
              className="p-4 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại để xác nhận xóa..."
                className="flex-1 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-red-600"
              />
              <button
                type="submit"
                disabled={deletingAccount}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition disabled:opacity-50 shrink-0"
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
