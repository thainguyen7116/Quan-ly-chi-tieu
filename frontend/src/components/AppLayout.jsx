/**
 * ============================================================================
 * AppLayout.jsx — Khung giao diện chính sau khi đăng nhập
 * ============================================================================
 * Bố cục responsive:
 *  - Desktop (>= 1024px): Sidebar cố định bên trái (logo -> Tổng quan, nút
 *    "Ghi giao dịch mới", menu điều hướng, mục Quản trị nếu là admin, thẻ user + đăng xuất).
 *  - Mobile (< 1024px): Header gọn phía trên + thanh điều hướng đáy (Bottom Nav)
 *    có nút `+` nổi ở giữa để ghi giao dịch nhanh từ mọi trang.
 *
 * Luồng chia sẻ trạng thái với các trang con (`Outlet context`):
 *  - AppLayout giữ state mở/đóng `TransactionModal` dùng chung cho toàn ứng dụng
 *    và truyền `{ openAddModal, openEditModal, refreshKey, triggerRefresh }`
 *    xuống mọi trang con qua React Router `<Outlet context={...} />`.
 *  - Khi tạo/sửa giao dịch thành công -> `triggerRefresh()` tăng `refreshKey`,
 *    các trang con (Dashboard, Transactions, Wallets, Budgets...) lắng nghe
 *    `refreshKey` trong `useEffect` để tự tải lại số liệu mới nhất.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Star } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { adminService } from '../services/adminService'
import { announcementService } from '../services/announcementService'
import BrandMark from './ui/BrandMark'
import UserAvatar from './ui/UserAvatar'
import TransactionModal from './TransactionModal'
import { NotificationBellButton, NotificationModal } from './NotificationBell'
import FeedbackModal from './FeedbackModal'

// ==================== HẰNG SỐ & COMPONENT PHỤ ====================

/**
 * Component vẽ bộ biểu tượng SVG nét mảnh (strokeWidth 1.75) đồng nhất cho toàn thanh điều hướng.
 * Nhận `name` để chọn đúng nét vẽ tương ứng trong bảng tra cứu `icons`.
 */
function NavGlyph({ name, className = 'w-5 h-5' }) {
  // Bảng ánh xạ tên icon -> các thẻ hình học SVG (dùng `currentColor` để ăn theo màu chữ)
  const icons = {
    overview: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    ledger: (
      <>
        <path d="M5.5 4h13v16l-2.5-1.6L13.5 20 12 18.4 10.5 20 8 18.4 5.5 20V4Z" />
        <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" />
      </>
    ),
    wallets: (
      <>
        <rect x="3.5" y="6" width="17" height="12.5" rx="2" />
        <path d="M14.5 11H20.5v3.5h-6a1.75 1.75 0 0 1 0-3.5Z" />
      </>
    ),
    budgets: (
      <>
        <path d="M12 4a8 8 0 1 0 8 8h-8V4Z" />
        <path d="M14.5 4.4A8 8 0 0 1 19.6 9.5H14.5V4.4Z" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3.5v2M12 18.5v2M4.9 7.8l1.7 1M17.4 15.2l1.7 1M4.9 16.2l1.7-1M17.4 8.8l1.7-1" />
      </>
    ),
    admin: (
      <>
        <path d="M12 3.5 5 6.5v5c0 4.2 3 7.5 7 9 4-1.5 7-4.8 7-9v-5l-7-3Z" />
        <path d="M9.5 12.2 11.2 14l3.5-3.8" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    logout: (
      <>
        <path d="M9 4.5H5.5a1.5 1.5 0 0 0-1.5 1.5v12a1.5 1.5 0 0 0 1.5 1.5H9" />
        <path d="M15 8l4 4-4 4M19 12H9.5" />
      </>
    ),
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  )
}

// Danh sách 5 mục điều hướng chính hiển thị trên Sidebar Desktop
const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: 'overview' },
  { to: '/transactions', label: 'Sổ giao dịch', icon: 'ledger' },
  { to: '/wallets', label: 'Ví tiền', icon: 'wallets' },
  { to: '/budgets', label: 'Ngân sách', icon: 'budgets' },
  { to: '/settings', label: 'Cài đặt', icon: 'settings' },
]

export default function AppLayout() {
  // ==================== STATE & HOOK ====================
  // Lấy thông tin tài khoản hiện tại và hàm đăng xuất từ AuthContext
  const { user, logout } = useAuth()
  // Hook điều hướng bằng code (dùng sau khi đăng xuất để đẩy về /login)
  const navigate = useNavigate()

  // Bật/tắt modal Thêm/Sửa giao dịch dùng chung cho toàn ứng dụng
  const [isTxModalOpen, setIsTxModalOpen] = useState(false)
  // Lưu bản ghi giao dịch đang chỉnh sửa; `null` nghĩa là đang ở chế độ thêm giao dịch mới
  const [editingTx, setEditingTx] = useState(null)
  // Bộ đếm tín hiệu đồng bộ: mỗi khi tăng lên 1, các trang con đang lắng nghe `refreshKey` sẽ tự gọi lại API
  const [refreshKey, setRefreshKey] = useState(0)
  // Bật/tắt modal Góp ý & Đánh giá 1-5 sao dùng chung
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false)
  // Số góp ý mới chưa đọc hiển thị dạng badge trên menu Quản trị (chỉ tải khi là Admin)
  const [unreadFeedbacks, setUnreadFeedbacks] = useState(0)
  // Trạng thái Thông báo cập nhật (quản lý 1 lần duy nhất tại AppLayout để tránh gọi trùng API giữa Desktop/Mobile)
  const [isNotifOpen, setIsNotifOpen] = useState(false)
  const [announcements, setAnnouncements] = useState([])
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0)
  const [loadingNotif, setLoadingNotif] = useState(false)
  const [markingAllNotif, setMarkingAllNotif] = useState(false)
  // Lưu mốc thời gian gọi nền gần nhất để tránh gọi lại liên tục mỗi lần đóng bàn phím/chuyển tab
  const lastBgSyncRef = useRef(0)

  const loadAnnouncements = useCallback(async (showLoader = false) => {
    if (showLoader) setLoadingNotif(true)
    try {
      const data = await announcementService.getAll()
      setAnnouncements(data.announcements || [])
      setUnreadAnnouncements(Number(data.unreadCount || 0))
    } catch {
      // Giữ im lặng khi tải nền để không làm phiền người dùng
    } finally {
      if (showLoader) setLoadingNotif(false)
    }
  }, [])

  const loadAdminUnread = useCallback(() => {
    if (user?.role !== 'admin') {
      setUnreadFeedbacks(0)
      return
    }
    adminService
      .getOverview()
      .then((ov) => setUnreadFeedbacks(Number(ov?.unreadFeedbacks || 0)))
      .catch(() => {})
  }, [user?.role])

  useEffect(() => {
    lastBgSyncRef.current = Date.now()
    loadAnnouncements(false)
    loadAdminUnread()

    const onAnnouncementsUpdated = () => loadAnnouncements(false)
    const onFeedbackChanged = () => loadAdminUnread()
    const onFocus = () => {
      // Chỉ đồng bộ nền lại khi đã qua ít nhất 60 giây kể từ lần trước
      if (Date.now() - lastBgSyncRef.current < 60_000) return
      lastBgSyncRef.current = Date.now()
      loadAnnouncements(false)
      loadAdminUnread()
    }

    window.addEventListener('announcements-updated', onAnnouncementsUpdated)
    window.addEventListener('admin-feedback-updated', onFeedbackChanged)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('announcements-updated', onAnnouncementsUpdated)
      window.removeEventListener('admin-feedback-updated', onFeedbackChanged)
      window.removeEventListener('focus', onFocus)
    }
  }, [loadAnnouncements, loadAdminUnread])

  const openNotifModal = () => {
    setIsNotifOpen(true)
    loadAnnouncements(announcements.length === 0)
  }

  const handleReadAnnouncement = async (item) => {
    if (item.is_read) return
    setAnnouncements((prev) => prev.map((a) => (a.id === item.id ? { ...a, is_read: true } : a)))
    setUnreadAnnouncements((c) => Math.max(0, c - 1))
    try {
      await announcementService.markRead(item.id)
    } catch {
      loadAnnouncements(false)
    }
  }

  const handleReadAllAnnouncements = async () => {
    if (unreadAnnouncements === 0 || markingAllNotif) return
    setMarkingAllNotif(true)
    try {
      await announcementService.markAllRead()
      setAnnouncements((prev) => prev.map((a) => ({ ...a, is_read: true })))
      setUnreadAnnouncements(0)
      toast.success('Đã đánh dấu đọc tất cả thông báo')
    } catch {
      toast.error('Không thể cập nhật trạng thái đọc')
    } finally {
      setMarkingAllNotif(false)
    }
  }

  const openFeedbackModal = () => setIsFeedbackOpen(true)

  // ==================== HÀM XỬ LÝ SỰ KIỆN ====================

  // Mở modal ở chế độ thêm giao dịch mới (xóa dữ liệu sửa cũ trước khi mở)
  const openAddModal = () => {
    setEditingTx(null)
    setIsTxModalOpen(true)
  }

  // Mở modal ở chế độ chỉnh sửa giao dịch đã chọn (`tx` được truyền từ trang con qua Outlet context)
  const openEditModal = (tx) => {
    setEditingTx(tx)
    setIsTxModalOpen(true)
  }

  // Tăng `refreshKey` để thông báo cho trang con tải lại dữ liệu mới nhất sau khi thêm/sửa giao dịch
  const triggerRefresh = () => setRefreshKey((k) => k + 1)

  // Đăng xuất: xóa token + thông tin user khỏi context/localStorage rồi chuyển hướng về trang Đăng nhập
  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // ==================== GIAO DIỆN JSX ====================
  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0D1412] flex">
      {/* ==================== KHU VỰC 1: SIDEBAR DESKTOP (>= 1024px) ==================== */}
      {/* Cố định bên trái rộng w-64 (256px), tự động ẩn trên màn hình nhỏ hơn `lg` */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white dark:bg-[#141E1B] border-r border-[#DCE7E2] dark:border-[#253630] fixed inset-y-0 left-0 z-30">
        {/* Logo thương hiệu (bấm về Tổng quan) + Chuông thông báo cập nhật */}
        <div className="px-4 py-4 flex items-center justify-between gap-2 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
          <Link
            to="/"
            title="Về màn hình Tổng quan"
            className="flex items-center gap-3 min-w-0 flex-1 rounded-xl p-1 -m-1 hover:bg-[#F7FAF8] dark:hover:bg-[#182521] transition"
          >
            <BrandMark size={36} />
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-wide text-[#2D7A63] dark:text-[#5CC9A7] leading-tight truncate">
                Sổ Chi Tiêu
              </h1>
              <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] mt-0.5 truncate">Tài chính cá nhân</p>
            </div>
          </Link>
          <NotificationBellButton unreadCount={unreadAnnouncements} onClick={openNotifModal} />
        </div>

        {/* Nút hành động chính (CTA): mở modal ghi giao dịch mới từ bất kỳ trang nào */}
        <div className="p-4">
          <button
            onClick={openAddModal}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
          >
            <NavGlyph name="plus" className="w-4 h-4" />
            Ghi giao dịch mới
          </button>
        </div>

        {/* Danh sách mục điều hướng chính trên Sidebar */}
        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              // `end` bắt buộc khớp chính xác '/' để mục Tổng quan không bị active khi ở các route khác
              end={to === '/'}
              className={({ isActive }) =>
                `relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] transition ${
                  isActive
                    ? 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] font-bold'
                    : 'text-[#4E645C] dark:text-[#9BB2A8] hover:bg-[#F4F8F6] dark:hover:bg-[#1A2723] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {/* Thanh dọc nhỏ bên trái đánh dấu mục đang được chọn */}
                  {isActive && (
                    <span className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#2D7A63] dark:bg-[#5CC9A7]" />
                  )}
                  <NavGlyph name={icon} className="w-[18px] h-[18px]" />
                  {label}
                </>
              )}
            </NavLink>
          ))}

          {/* Mục Quản trị tách riêng bên dưới đường kẻ: chỉ hiển thị khi tài khoản có vai trò 'admin' */}
          {user?.role === 'admin' && (
            <div className="pt-2 mt-2 border-t border-[#ECF2EF] dark:border-[#1E2D28]">
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] transition ${
                    isActive
                      ? 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] font-bold'
                      : 'text-[#4E645C] dark:text-[#9BB2A8] hover:bg-[#F4F8F6] dark:hover:bg-[#1A2723] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#2D7A63] dark:bg-[#5CC9A7]" />
                    )}
                    <NavGlyph name="admin" className="w-[18px] h-[18px]" />
                    <span className="flex-1">Quản trị</span>
                    {unreadFeedbacks > 0 && (
                      <span
                        title={`${unreadFeedbacks} góp ý mới chưa đọc`}
                        className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D93838] text-white text-[11px] font-bold flex items-center justify-center tabular-nums"
                      >
                        {unreadFeedbacks > 9 ? '9+' : unreadFeedbacks}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </div>
          )}
        </nav>

        {/* Lối tắt Hướng dẫn sử dụng & Góp ý 1-5 sao gọn ngay trên chân Sidebar */}
        <div className="px-3 pb-2 space-y-0.5">
          <Link
            to="/guide"
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#4E645C] dark:text-[#9BB2A8] hover:bg-[#F4F8F6] dark:hover:bg-[#1A2723] hover:text-[#236350] dark:hover:text-[#6EE7B7] transition"
          >
            <BookOpen className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7] shrink-0" />
            Hướng dẫn sử dụng
          </Link>
          <button
            type="button"
            onClick={openFeedbackModal}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#4E645C] dark:text-[#9BB2A8] hover:bg-[#F4F8F6] dark:hover:bg-[#1A2723] hover:text-[#236350] dark:hover:text-[#6EE7B7] transition"
          >
            <Star className="w-4 h-4 text-amber-500 shrink-0" />
            Góp ý & Đánh giá
          </button>
        </div>

        {/* Chân Sidebar: thẻ thông tin tài khoản (bấm vào tới /settings) + nút Đăng xuất */}
        <div className="p-4 border-t border-[#ECF2EF] dark:border-[#1E2D28] flex items-center justify-between gap-2">
          <Link
            to="/settings"
            title="Cài đặt"
            className="flex items-center gap-2.5 min-w-0 flex-1 rounded-xl p-1 -m-1 hover:bg-[#F4F8F6] dark:hover:bg-[#1A2723] transition"
          >
            <UserAvatar user={user} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">{user?.full_name}</p>
                {/* Huy hiệu Admin giúp nhận diện nhanh tài khoản quản trị */}
                {user?.role === 'admin' && (
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] shrink-0">
                    Admin
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] truncate">
                {user?.email || user?.phone || 'Tài khoản cá nhân'}
              </p>
            </div>
          </Link>
          {/* Nút Đăng xuất nhanh */}
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-2 text-[#6B8279] dark:text-[#93ABA1] hover:text-[#C93B3B] dark:hover:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition shrink-0"
          >
            <NavGlyph name="logout" className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* ==================== NỘI DUNG CHÍNH (ĐẨY LỀ TRÁI TRÊN DESKTOP & ĐỆM ĐÁY TRÊN MOBILE) ==================== */}
      {/* `lg:ml-64` chừa chỗ cho Sidebar cố định; `pb-28` chừa chỗ cho thanh điều hướng nổi (Floating Pill) trên Mobile */}
      <main className="flex-1 lg:ml-64 pb-28 lg:pb-10">
        {/* ==================== KHU VỰC 2: MOBILE HEADER (< 1024px) ==================== */}
        {/* Thanh tiêu đề dính trên cùng (sticky top-0) nền đặc giúp cuộn mượt 60fps trên điện thoại */}
        <header className="lg:hidden sticky top-0 z-20 bg-white dark:bg-[#141E1B] border-b border-[#DCE7E2] dark:border-[#253630] px-4 py-3 flex items-center justify-between">
          {/* Logo thu gọn về trang Tổng quan */}
          <Link
            to="/"
            title="Về màn hình Tổng quan"
            className="flex items-center gap-2.5 hover:opacity-85 transition"
          >
            <BrandMark size={28} />
            <span className="text-base font-bold text-[#2D7A63] dark:text-[#5CC9A7]">Sổ Chi Tiêu</span>
          </Link>

          {/* Cụm phím tắt bên phải: Chuông thông báo, Quản trị (nếu là admin), Ví tiền và Avatar */}
          <div className="flex items-center gap-1.5">
            <NotificationBellButton unreadCount={unreadAnnouncements} onClick={openNotifModal} />
            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    isActive
                      ? 'bg-[#2D7A63] text-white border-[#2D7A63]'
                      : 'bg-[#F6F8F7] dark:bg-[#1B2823] text-[#236350] dark:text-[#6EE7B7] border-[#DCE7E2] dark:border-[#253630]'
                  }`
                }
              >
                <NavGlyph name="admin" className="w-3.5 h-3.5" />
                Quản trị
                {unreadFeedbacks > 0 && (
                  <span className="ml-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D93838] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadFeedbacks > 9 ? '9+' : unreadFeedbacks}
                  </span>
                )}
              </NavLink>
            )}
            <NavLink
              to="/wallets"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  isActive
                    ? 'bg-[#2D7A63] text-white border-[#2D7A63]'
                    : 'bg-[#F6F8F7] dark:bg-[#1B2823] text-[#236350] dark:text-[#6EE7B7] border-[#DCE7E2] dark:border-[#253630]'
                }`
              }
            >
              <NavGlyph name="wallets" className="w-3.5 h-3.5" />
              Ví tiền
            </NavLink>
            <Link to="/settings" title="Cài đặt tài khoản" aria-label="Cài đặt tài khoản">
              <UserAvatar user={user} size="sm" />
            </Link>
          </div>
        </header>

        {/* Vùng hiển thị trang con được giới hạn bề rộng tối đa `max-w-5xl` */}
        {/* Truyền `Outlet context` xuống mọi trang con (đọc bằng `useOutletContext()`):
            - `openAddModal`: mở modal ghi giao dịch mới
            - `openEditModal`: mở modal sửa một giao dịch có sẵn
            - `refreshKey`: số đếm để các trang con đưa vào dependency của `useEffect` nhằm tự tải lại dữ liệu
            - `triggerRefresh`: cho phép trang con chủ động yêu cầu đồng bộ lại dữ liệu */}
        <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
          <Outlet context={{ openAddModal, openEditModal, openFeedbackModal, refreshKey, triggerRefresh }} />
        </div>
      </main>

      {/* ==================== KHU VỰC 3: BOTTOM NAVIGATION MOBILE (< 1024px) ==================== */}
      {/* Thanh điều hướng dạng viên thuốc nổi (Floating Glass Pill) tách khỏi mép đáy theo phong cách hiện đại */}
      <div
        className="lg:hidden fixed inset-x-0 z-30 px-3 pointer-events-none transform-gpu"
        style={{ bottom: 'max(16px, calc(env(safe-area-inset-bottom) + 10px))' }}
      >
        <nav
          aria-label="Điều hướng chính"
          className="pointer-events-auto max-w-[430px] mx-auto rounded-full bg-white/95 dark:bg-[#16221E]/95 backdrop-blur-md border border-[#DCE7E2]/90 dark:border-white/10 p-1.5 shadow-[0_8px_28px_rgba(18,38,31,0.12),0_2px_6px_rgba(18,38,31,0.06)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
        >
          <div className="grid grid-cols-[1fr_1fr_52px_1fr_1fr] items-center gap-0.5">
            {/* Cột 1: Tổng quan */}
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[10.5px] leading-tight font-semibold whitespace-nowrap transition-all duration-200 active:scale-95 ${
                  isActive
                    ? 'bg-[#EAF3F0] dark:bg-[#1E3A31] text-[#236350] dark:text-[#6EE7B7]'
                    : 'text-[#687F76] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`
              }
            >
              <NavGlyph name="overview" className="w-[19px] h-[19px]" />
              Tổng quan
            </NavLink>

            {/* Cột 2: Sổ thu chi */}
            <NavLink
              to="/transactions"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[10.5px] leading-tight font-semibold whitespace-nowrap transition-all duration-200 active:scale-95 ${
                  isActive
                    ? 'bg-[#EAF3F0] dark:bg-[#1E3A31] text-[#236350] dark:text-[#6EE7B7]'
                    : 'text-[#687F76] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`
              }
            >
              <NavGlyph name="ledger" className="w-[19px] h-[19px]" />
              Sổ thu chi
            </NavLink>

            {/* Cột 3 (Giữa): Nút tròn `+` gọn gàng ngay trong thanh nổi để ghi giao dịch nhanh */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={openAddModal}
                aria-label="Ghi giao dịch"
                className="w-11 h-11 rounded-full bg-gradient-to-br from-[#31876C] to-[#215E4C] hover:from-[#2B7B62] hover:to-[#1B5141] text-white shadow-[0_4px_12px_rgba(45,122,99,0.36)] active:scale-95 flex items-center justify-center transition-all duration-200"
              >
                <NavGlyph name="plus" className="w-5 h-5" />
              </button>
            </div>

            {/* Cột 4: Ngân sách */}
            <NavLink
              to="/budgets"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[10.5px] leading-tight font-semibold whitespace-nowrap transition-all duration-200 active:scale-95 ${
                  isActive
                    ? 'bg-[#EAF3F0] dark:bg-[#1E3A31] text-[#236350] dark:text-[#6EE7B7]'
                    : 'text-[#687F76] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`
              }
            >
              <NavGlyph name="budgets" className="w-[19px] h-[19px]" />
              Ngân sách
            </NavLink>

            {/* Cột 5: Cài đặt */}
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-full text-[10.5px] leading-tight font-semibold whitespace-nowrap transition-all duration-200 active:scale-95 ${
                  isActive
                    ? 'bg-[#EAF3F0] dark:bg-[#1E3A31] text-[#236350] dark:text-[#6EE7B7]'
                    : 'text-[#687F76] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`
              }
            >
              <NavGlyph name="settings" className="w-[19px] h-[19px]" />
              Cài đặt
            </NavLink>
          </div>
        </nav>
      </div>

      {/* ==================== MODAL THÊM / SỬA GIAO DỊCH DÙNG CHUNG ==================== */}
      {/* Gắn ở cấp AppLayout để mọi nút "Ghi giao dịch" ở Sidebar, Bottom Nav và các trang con đều dùng chung 1 instance */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        editingTx={editingTx}
        onSuccess={triggerRefresh}
      />

      {/* ==================== MODAL GÓP Ý & ĐÁNH GIÁ 1-5 SAO DÙNG CHUNG ==================== */}
      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} />

      {/* ==================== MODAL THÔNG BÁO CẬP NHẬT DÙNG CHUNG ==================== */}
      <NotificationModal
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        announcements={announcements}
        unreadCount={unreadAnnouncements}
        loading={loadingNotif}
        markingAll={markingAllNotif}
        onReadItem={handleReadAnnouncement}
        onReadAll={handleReadAllAnnouncements}
      />
    </div>
  )
}
