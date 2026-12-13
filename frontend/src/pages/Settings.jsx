/**
 * ============================================================================
 * Settings.jsx — Trang Cài đặt tài khoản & Giao diện (Route `/settings`)
 * ============================================================================
 * Tập hợp các nhóm cấu hình người dùng:
 *  1. Chế độ giao diện: Chế độ sáng / Chế độ tối (`useTheme().setThemeMode`, lưu DB + localStorage).
 *  2. Ảnh đại diện & Hồ sơ:
 *     - Bấm thẳng vào ảnh đại diện -> mở hộp xem ảnh phóng to (Lightbox, bấm ESC để đóng).
 *     - Bấm nút máy ảnh / "Đổi ảnh" -> chọn tệp từ thiết bị -> mở `AvatarCropModal`
 *       để kéo & thu phóng -> xuất JPEG base64 -> lưu qua `authService.updateAvatar`.
 *     - Luôn gọi `URL.revokeObjectURL` khi đóng modal/unmount để tránh rò rỉ bộ nhớ trình duyệt.
 *  3. Đổi mật khẩu & Đăng xuất thiết bị khác:
 *     - Backend tăng `token_version` để đá các phiên cũ và cấp JWT mới cho máy hiện tại ->
 *       frontend lưu ngay token mới vào `localStorage` để không tự bị đăng xuất.
 *  4. Chu kỳ lương, đơn vị tiền tệ và xóa tài khoản vĩnh viễn (yêu cầu nhập mật khẩu xác nhận).
 */

import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Camera, Moon, Smartphone, Star, Sun, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { usePwaInstall } from '../hooks/usePwaInstall'
import { authService } from '../services/authService'
import { EyeGlyph } from '../components/ui/RevealableMoney'
import UserAvatar from '../components/ui/UserAvatar'
import AvatarCropModal from '../components/AvatarCropModal'
import InstallAppModal from '../components/InstallAppModal'

// ============================================================================
// HẰNG SỐ GIỚI HẠN DUNG LƯỢNG ẢNH GỐC TRƯỚC KHI CẮT
// ============================================================================

const MAX_RAW_AVATAR_BYTES = 10 * 1024 * 1024 // 10MB

export default function Settings() {
  // ==========================================================================
  // CONTEXT, STATE & REF
  // ==========================================================================

  // Lấy thông tin user, hàm đăng xuất/cập nhật user, chế độ theme, trạng thái PWA và điều hướng
  const { user, logout, updateUser } = useAuth()
  const { theme, setThemeMode } = useTheme()
  const { isStandalone } = usePwaInstall()
  const { openFeedbackModal } = useOutletContext()
  const navigate = useNavigate()

  const [showInstallModal, setShowInstallModal] = useState(false)

  // Nhóm ref/state cho luồng ảnh đại diện: chọn file -> cắt ảnh -> tải lên -> xem phóng to (Lightbox)
  const fileInputRef = useRef(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [cropImageSrc, setCropImageSrc] = useState(null)
  const [showAvatarLightbox, setShowAvatarLightbox] = useState(false)

  // Nhóm state form cập nhật họ tên hồ sơ cá nhân
  const [fullName, setFullName] = useState(user?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  // Nhóm state cấu hình đơn vị tiền tệ và ngày bắt đầu chu kỳ lương
  const [currency, setCurrency] = useState(user?.currency || 'VND')
  const [cycleStartDay, setCycleStartDay] = useState(user?.cycle_start_day ?? 1)
  const [savingPrefs, setSavingPrefs] = useState(false)

  // Nhóm state form đổi mật khẩu (kèm nút bật/tắt hiện mật khẩu cho cả 3 ô)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  // Nhóm state bảo mật phiên & xóa tài khoản vĩnh viễn
  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const [showDeleteForm, setShowDeleteForm] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)

  // ==========================================================================
  // EFFECT ĐỒNG BỘ DỮ LIỆU, DỌN BỘ NHỚ ẢNH & PHÍM TẮT LIGHTBOX
  // ==========================================================================

  // Đồng bộ lại các ô nhập khi thông tin `user` trong AuthContext thay đổi
  useEffect(() => {
    setFullName(user?.full_name || '')
    setCurrency(user?.currency || 'VND')
    setCycleStartDay(user?.cycle_start_day ?? 1)
  }, [user])

  // Dọn bộ nhớ Object URL tạm mỗi khi đổi ảnh cắt hoặc rời trang Settings
  useEffect(() => {
    return () => {
      if (cropImageSrc) URL.revokeObjectURL(cropImageSrc)
    }
  }, [cropImageSrc])

  // Cho phép nhấn phím ESC để đóng chế độ xem ảnh đại diện phóng to
  useEffect(() => {
    if (!showAvatarLightbox) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowAvatarLightbox(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showAvatarLightbox])

  // ==========================================================================
  // HÀM XỬ LÝ LUỒNG ẢNH ĐẠI DIỆN (CHỌN FILE -> CẮT -> UPLOAD -> GỠ)
  // ==========================================================================

  // Kích hoạt input file ẩn để người dùng chọn ảnh từ máy
  const handleOpenPhotoPicker = () => {
    if (uploadingAvatar) return
    fileInputRef.current?.click()
  }

  // Đóng modal cắt ảnh và giải phóng Object URL tạm ngay lập tức
  const handleCloseCrop = () => {
    if (uploadingAvatar) return
    if (cropImageSrc) URL.revokeObjectURL(cropImageSrc)
    setCropImageSrc(null)
  }

  // Bước 1: Kiểm tra định dạng và dung lượng file ảnh vừa chọn rồi tạo Object URL mở AvatarCropModal
  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0]
    // Reset value để người dùng vẫn kích hoạt onChange nếu chọn lại đúng tệp cũ
    e.target.value = ''
    if (!file) return

    // Chặn các tệp không phải hình ảnh
    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh hợp lệ')
      return
    }
    // Chặn ảnh vượt ngưỡng 10MB trước khi đưa vào canvas cắt
    if (file.size > MAX_RAW_AVATAR_BYTES) {
      toast.error('Ảnh quá lớn, vui lòng chọn ảnh dưới 10MB')
      return
    }

    // Thu hồi URL tạm cũ (nếu có) và nạp URL tạm mới để mở modal crop
    if (cropImageSrc) URL.revokeObjectURL(cropImageSrc)
    setCropImageSrc(URL.createObjectURL(file))
  }

  // Bước 2: Nhận chuỗi JPEG base64 sau khi người dùng cắt xong -> gửi API lưu -> cập nhật AuthContext
  const handleConfirmCropAvatar = async (croppedDataUrl) => {
    setUploadingAvatar(true)
    try {
      const res = await authService.updateAvatar({ avatar: croppedDataUrl })
      // Cập nhật ngay user trong context để ảnh đại diện đổi tức thì trên toàn giao diện
      updateUser(res.data.data)
      toast.success(res.data?.message || 'Đã cập nhật ảnh đại diện')
      // Giải phóng URL tạm và đóng modal crop
      if (cropImageSrc) URL.revokeObjectURL(cropImageSrc)
      setCropImageSrc(null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật ảnh đại diện thất bại')
    } finally {
      setUploadingAvatar(false)
    }
  }

  // Gỡ ảnh đại diện hiện tại (gửi avatar: null lên backend để quay về avatar chữ cái mặc định)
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

  // ==========================================================================
  // HÀM XỬ LÝ GIAO DIỆN, HỒ SƠ, TÙY CHỌN & BẢO MẬT TÀI KHOẢN
  // ==========================================================================

  // Chuyển đổi giữa chế độ sáng ('light') và chế độ tối ('dark')
  const handleSelectTheme = async (nextTheme) => {
    if (theme === nextTheme) return
    await setThemeMode(nextTheme)
    toast.success(nextTheme === 'dark' ? 'Đã chuyển sang chế độ tối' : 'Đã chuyển sang chế độ sáng')
  }

  // Lưu thay đổi họ tên cá nhân
  const handleUpdateProfile = async (e) => {
    e.preventDefault()
    // Kiểm tra độ dài tối thiểu sau khi cắt khoảng trắng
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

  // Lưu tùy chọn đơn vị tiền tệ và ngày bắt đầu chu kỳ lương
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

  // Đổi mật khẩu: kiểm tra hợp lệ -> gọi API -> lưu JWT mới (do backend tăng token_version) -> xóa trắng form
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
      // Ghi đè token mới cho phiên hiện tại để máy này không bị đăng xuất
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

  // Đăng xuất toàn bộ các thiết bị khác (tăng token_version trên backend và giữ lại token mới cho máy hiện tại)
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

  // Xóa tài khoản vĩnh viễn sau khi xác nhận mật khẩu hiện tại, rồi đăng xuất về trang đăng nhập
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

  // Đăng xuất phiên hiện tại trên trình duyệt này
  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <div className="space-y-6">
      {/* Header + chuyển đổi giao diện */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Cài đặt</h2>

        <div
          role="radiogroup"
          aria-label="Giao diện"
          className="inline-flex items-center p-1 rounded-xl bg-[#EAEFEC] dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630]"
        >
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'light'}
            onClick={() => handleSelectTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              theme === 'light'
                ? 'bg-white text-[#1F2E29] shadow-xs'
                : 'text-[#5E746C] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Chế độ sáng
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={theme === 'dark'}
            onClick={() => handleSelectTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              theme === 'dark'
                ? 'bg-[#21352E] text-[#E7F0EC] shadow-xs'
                : 'text-[#5E746C] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Chế độ tối
          </button>
        </div>
      </div>

      {/* Hàng 1: 1. Thông tin cá nhân  +  2. Quản lý nhanh (đưa Hướng dẫn & Góp ý lên đầu cho dễ thấy) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. Form cập nhật thông tin cá nhân & ảnh đại diện */}
        <form onSubmit={handleUpdateProfile} className="ledger-card p-5 rounded-2xl space-y-4">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC] pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            Thông tin cá nhân
          </h3>

          {/* Khu vực ảnh đại diện: bấm ảnh mở Lightbox, bấm nút máy ảnh/Đổi ảnh mở hộp chọn tệp */}
          <div className="flex items-center gap-4 pt-1">
            <div className="relative shrink-0">
              {/* Nút bọc ảnh đại diện -> mở Lightbox nếu đã có ảnh */}
              <button
                type="button"
                onClick={() => {
                  if (user?.avatar) setShowAvatarLightbox(true)
                }}
                aria-label={user?.avatar ? 'Xem ảnh lớn' : 'Ảnh hồ sơ'}
                className={`block rounded-full focus:outline-none focus:ring-2 focus:ring-[#2D7A63] focus:ring-offset-2 dark:focus:ring-offset-[#141E1B] ${
                  user?.avatar ? 'cursor-zoom-in hover:opacity-95 transition' : 'cursor-default'
                }`}
              >
                <UserAvatar user={user} size="xl" />
              </button>

              {/* Nút icon máy ảnh ở góc dưới phải -> kích hoạt chọn tệp ảnh mới */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleOpenPhotoPicker()
                }}
                disabled={uploadingAvatar}
                aria-label="Chọn ảnh mới"
                title="Chọn ảnh mới"
                className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#2D7A63] hover:bg-[#236350] text-white border-2 border-white dark:border-[#141E1B] flex items-center justify-center shadow-sm transition disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>

              {/* Input chọn tệp hình ảnh ẩn */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-[#182920] dark:text-[#E7F0EC] truncate">
                {user?.full_name}
              </p>
              <p className="text-xs text-[#6B8074] dark:text-[#93ABA1] truncate">
                {user?.email}
              </p>
              <div className="flex items-center gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={handleOpenPhotoPicker}
                  disabled={uploadingAvatar}
                  className="px-3 py-1.5 rounded-lg border border-[#D4E6DC] dark:border-[#2B3E37] bg-white dark:bg-[#101815] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] text-[#182920] dark:text-[#E7F0EC] text-xs font-semibold transition disabled:opacity-50"
                >
                  {uploadingAvatar ? 'Đang tải...' : 'Đổi ảnh'}
                </button>
                {user?.avatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={uploadingAvatar}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#6B8074] dark:text-[#93ABA1] hover:text-red-600 dark:hover:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-50"
                  >
                    Gỡ ảnh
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

        {/* 2. Quản lý nhanh — làm nổi bật Hướng dẫn sử dụng (có ngón tay chỉ) và Góp ý 1–5 sao */}
        <div className="ledger-card p-5 rounded-2xl space-y-3">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC] pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            Quản lý nhanh
          </h3>

          {/* Mục nổi bật 1: Hướng dẫn sử dụng cho người mới kèm biểu tượng ngón tay chỉ */}
          <Link
            to="/guide"
            className="group relative flex items-center justify-between gap-3 p-3.5 rounded-xl bg-gradient-to-r from-[#EAF5F0] to-[#F3FAF7] dark:from-[#173229] dark:to-[#152620] hover:from-[#DFEFE8] hover:to-[#EAF5F0] dark:hover:from-[#1C3D32] dark:hover:to-[#183028] border-2 border-[#2D7A63]/55 dark:border-[#5CC9A7]/50 shadow-xs transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#2D7A63] text-white flex items-center justify-center shrink-0 shadow-xs">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="animate-nudge-x text-base leading-none" aria-hidden="true">
                    👉
                  </span>
                  <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Hướng dẫn sử dụng</p>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#2D7A63] text-white">
                    Nên xem
                  </span>
                </div>
                <p className="text-xs text-[#3F5C52] dark:text-[#A8C4B9] mt-0.5">
                  Cách dùng từng mục có hình khoanh đỏ &amp; ví dụ thực tế
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#2D7A63] group-hover:bg-[#236350] text-white text-xs font-bold shrink-0 transition">
              Xem →
            </span>
          </Link>

          {/* Mục nổi bật 2: Góp ý & Đánh giá 1–5 sao */}
          <button
            type="button"
            onClick={openFeedbackModal}
            className="w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 hover:bg-amber-100/70 dark:hover:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800/60 transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 dark:bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
                <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Góp ý &amp; Đánh giá</p>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-300">
                    1–5★
                  </span>
                </div>
                <p className="text-xs text-[#6B5A3B] dark:text-[#D5C39C] mt-0.5">
                  Chấm sao, báo lỗi hoặc gửi góp ý để ứng dụng hoàn thiện hơn
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0">
              Gửi →
            </span>
          </button>

          {/* Mục 3: Cài đặt web thành ứng dụng (PWA) trên điện thoại / máy tính */}
          <button
            type="button"
            disabled={isStandalone}
            onClick={() => setShowInstallModal(true)}
            className="w-full text-left flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] hover:bg-[#E8F7EF] dark:hover:bg-[#1F352E] border border-[#DCECE3] dark:border-[#253630] transition disabled:opacity-75 disabled:cursor-default"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#EAF3F0] dark:bg-[#183028] text-[#2D7A63] dark:text-[#5CC9A7] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">
                  Cài đặt thành ứng dụng (App)
                </p>
                <p className="text-xs text-[#6B8074] dark:text-[#93ABA1]">
                  {isStandalone
                    ? 'Đang mở bằng ứng dụng toàn màn hình'
                    : 'Thêm ra màn hình chính iPhone, Android hoặc PC'}
                </p>
              </div>
            </div>
            {isStandalone ? (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] shrink-0">
                Đã cài
              </span>
            ) : (
              <span className="text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7] shrink-0">→</span>
            )}
          </button>

          {/* Mục 4 & 5: Lối tắt Danh mục & Ví tiền xếp 2 cột gọn gàng */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
            <Link
              to="/categories"
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] hover:bg-[#E8F7EF] dark:hover:bg-[#1F352E] border border-[#DCECE3] dark:border-[#253630] transition"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC] truncate">Danh mục thu chi</p>
                <p className="text-[11px] text-[#6B8074] dark:text-[#93ABA1] truncate">Thêm, sửa danh mục</p>
              </div>
              <span className="text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7] shrink-0">→</span>
            </Link>

            <Link
              to="/wallets"
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] hover:bg-[#E8F7EF] dark:hover:bg-[#1F352E] border border-[#DCECE3] dark:border-[#253630] transition"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC] truncate">Ví &amp; Nguồn tiền</p>
                <p className="text-[11px] text-[#6B8074] dark:text-[#93ABA1] truncate">Tiền mặt, ngân hàng</p>
              </div>
              <span className="text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7] shrink-0">→</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Hàng 2: 3. Tùy chọn chu kỳ & tiền tệ  +  4. Đổi mật khẩu */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 3. Thẻ cấu hình ngày bắt đầu chu kỳ lương (1..28) và đơn vị tiền tệ */}
        <div className="ledger-card p-5 rounded-2xl space-y-4">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC] pb-2.5 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
            Tùy chọn chu kỳ &amp; tiền tệ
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

        {/* 4. Form đổi mật khẩu kèm nút ẩn/hiện đồng bộ cả 3 trường */}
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

      {/* 5. Quản lý phiên đăng nhập & Khu vực xóa tài khoản vĩnh viễn */}
      <div className="ledger-card p-5 rounded-2xl divide-y divide-[#ECF4EF] dark:divide-[#1E2D28]">
        {/* Mục 4.1: Đăng xuất khỏi tất cả các thiết bị khác nhưng giữ nguyên thiết bị hiện tại */}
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

        {/* Mục 4.2: Đăng xuất khỏi trình duyệt hiện tại */}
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

        {/* Mục 4.3: Xóa tài khoản vĩnh viễn — yêu cầu nhập lại mật khẩu hiện tại để xác nhận */}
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

      {/* Modal hướng dẫn & kích hoạt cài đặt App (PWA) */}
      <InstallAppModal isOpen={showInstallModal} onClose={() => setShowInstallModal(false)} />

      {/* Modal cắt & thu phóng ảnh đại diện */}
      <AvatarCropModal
        isOpen={Boolean(cropImageSrc)}
        imageSrc={cropImageSrc}
        saving={uploadingAvatar}
        onClose={handleCloseCrop}
        onConfirm={handleConfirmCropAvatar}
      />

      {/* Xem ảnh đại diện phóng to (Lightbox): bấm nền tối, nút X hoặc phím ESC để đóng */}
      {showAvatarLightbox && user?.avatar && (
        <div
          onClick={() => setShowAvatarLightbox(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setShowAvatarLightbox(false)}
            aria-label="Đóng"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Ngăn sự kiện click lan ra overlay khi người dùng bấm vào ảnh hoặc nút Đổi ảnh */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-4 max-w-sm w-full"
          >
            <img
              src={user.avatar}
              alt={user.full_name || 'Ảnh hồ sơ'}
              className="w-72 h-72 sm:w-80 sm:h-80 rounded-full object-cover ring-4 ring-white/20 shadow-2xl"
            />
            <button
              type="button"
              onClick={() => {
                setShowAvatarLightbox(false)
                handleOpenPhotoPicker()
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
            >
              <Camera className="w-3.5 h-3.5" />
              Đổi ảnh mới
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
