import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import BrandMark from './ui/BrandMark'
import UserAvatar from './ui/UserAvatar'
import TransactionModal from './TransactionModal'

function NavGlyph({ name, className = 'w-5 h-5' }) {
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

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: 'overview' },
  { to: '/transactions', label: 'Sổ giao dịch', icon: 'ledger' },
  { to: '/wallets', label: 'Ví tiền', icon: 'wallets' },
  { to: '/budgets', label: 'Ngân sách', icon: 'budgets' },
  { to: '/settings', label: 'Cài đặt', icon: 'settings' },
]

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [isTxModalOpen, setIsTxModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const openAddModal = () => {
    setEditingTx(null)
    setIsTxModalOpen(true)
  }

  const openEditModal = (tx) => {
    setEditingTx(tx)
    setIsTxModalOpen(true)
  }

  const triggerRefresh = () => setRefreshKey((k) => k + 1)

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0D1412] flex transition-colors">
      {/* SIDEBAR (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white dark:bg-[#141E1B] border-r border-[#DCE7E2] dark:border-[#253630] fixed inset-y-0 left-0 z-30 transition-colors">
        <Link
          to="/"
          title="Về màn hình Tổng quan"
          className="px-5 py-5 flex items-center gap-3 border-b border-[#ECF2EF] dark:border-[#1E2D28] hover:bg-[#F7FAF8] dark:hover:bg-[#182521] transition"
        >
          <BrandMark size={36} />
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-wide text-[#2D7A63] dark:text-[#5CC9A7] leading-tight">
              Sổ Chi Tiêu
            </h1>
            <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] mt-0.5">Tài chính cá nhân</p>
          </div>
        </Link>

        <div className="p-4">
          <button
            onClick={openAddModal}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
          >
            <NavGlyph name="plus" className="w-4 h-4" />
            Ghi giao dịch mới
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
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
                  {isActive && (
                    <span className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#2D7A63] dark:bg-[#5CC9A7]" />
                  )}
                  <NavGlyph name={icon} className="w-[18px] h-[18px]" />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-[#ECF2EF] dark:border-[#1E2D28] flex items-center justify-between gap-2">
          <Link
            to="/settings"
            title="Cài đặt tài khoản & Ảnh đại diện"
            className="flex items-center gap-2.5 min-w-0 flex-1 rounded-xl p-1 -m-1 hover:bg-[#F4F8F6] dark:hover:bg-[#1A2723] transition"
          >
            <UserAvatar user={user} size="md" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">{user?.full_name}</p>
              <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] truncate">
                {user?.email || user?.phone || 'Tài khoản cá nhân'}
              </p>
            </div>
          </Link>
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-2 text-[#6B8279] dark:text-[#93ABA1] hover:text-[#C93B3B] dark:hover:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition shrink-0"
          >
            <NavGlyph name="logout" className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* NỘI DUNG CHÍNH */}
      <main className="flex-1 lg:ml-64 pb-24 lg:pb-10">
        {/* Header Mobile */}
        <header className="lg:hidden sticky top-0 z-20 bg-white/95 dark:bg-[#141E1B]/95 backdrop-blur-md border-b border-[#DCE7E2] dark:border-[#253630] px-4 py-3 flex items-center justify-between transition-colors">
          <Link
            to="/"
            title="Về màn hình Tổng quan"
            className="flex items-center gap-2.5 hover:opacity-85 transition"
          >
            <BrandMark size={28} />
            <span className="text-base font-bold text-[#2D7A63] dark:text-[#5CC9A7]">Sổ Chi Tiêu</span>
          </Link>
          <div className="flex items-center gap-2">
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

        <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
          <Outlet context={{ openAddModal, openEditModal, refreshKey, triggerRefresh }} />
        </div>
      </main>

      {/* BOTTOM NAVIGATION MOBILE (< 1024px) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-[#141E1B] border-t border-[#DCE7E2] dark:border-[#253630] z-30 px-2 py-1.5 shadow-[0_-4px_14px_rgba(31,46,41,0.05)] dark:shadow-[0_-4px_16px_rgba(0,0,0,0.35)]">
        <div className="grid grid-cols-5 items-center">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-semibold ${
                isActive ? 'text-[#2D7A63] dark:text-[#5CC9A7]' : 'text-[#7C9189] dark:text-[#7E968C]'
              }`
            }
          >
            <NavGlyph name="overview" className="w-5 h-5 mb-0.5" />
            Tổng quan
          </NavLink>

          <NavLink
            to="/transactions"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-semibold ${
                isActive ? 'text-[#2D7A63] dark:text-[#5CC9A7]' : 'text-[#7C9189] dark:text-[#7E968C]'
              }`
            }
          >
            <NavGlyph name="ledger" className="w-5 h-5 mb-0.5" />
            Sổ thu chi
          </NavLink>

          <div className="flex justify-center -mt-6">
            <button
              onClick={openAddModal}
              aria-label="Ghi giao dịch"
              className="w-13 h-13 rounded-full bg-[#2D7A63] hover:bg-[#236350] text-white shadow-lg flex items-center justify-center border-4 border-[#F6F8F7] dark:border-[#0D1412] transition"
            >
              <NavGlyph name="plus" className="w-6 h-6" />
            </button>
          </div>

          <NavLink
            to="/budgets"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-semibold ${
                isActive ? 'text-[#2D7A63] dark:text-[#5CC9A7]' : 'text-[#7C9189] dark:text-[#7E968C]'
              }`
            }
          >
            <NavGlyph name="budgets" className="w-5 h-5 mb-0.5" />
            Ngân sách
          </NavLink>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-semibold ${
                isActive ? 'text-[#2D7A63] dark:text-[#5CC9A7]' : 'text-[#7C9189] dark:text-[#7E968C]'
              }`
            }
          >
            <NavGlyph name="settings" className="w-5 h-5 mb-0.5" />
            Cài đặt
          </NavLink>
        </div>
      </nav>

      {/* MODAL THÊM / SỬA GIAO DỊCH */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        editingTx={editingTx}
        onSuccess={triggerRefresh}
      />
    </div>
  )
}
