import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  SquaresFour,
  Receipt,
  Wallet,
  ChartPieSlice,
  GearSix,
  Plus,
  SignOut,
} from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import BrandMark from './ui/BrandMark'
import TransactionModal from './TransactionModal'

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: SquaresFour },
  { to: '/transactions', label: 'Sổ giao dịch', icon: Receipt },
  { to: '/wallets', label: 'Ví tiền', icon: Wallet },
  { to: '/budgets', label: 'Ngân sách', icon: ChartPieSlice },
  { to: '/settings', label: 'Cài đặt', icon: GearSix },
]

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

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
    <div className="min-h-screen bg-[#F6F6F3] flex">
      {/* SIDEBAR DESKTOP (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-stone-200/80 fixed inset-y-0 left-0 z-30">
        <div className="px-5 py-5 flex items-center gap-3 border-b border-stone-100">
          <BrandMark size={34} />
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-[#14181F] leading-tight">
              Sổ Chi Tiêu
            </h1>
            <p className="text-[11px] text-stone-400 mt-0.5">Tài chính cá nhân</p>
          </div>
        </div>

        <div className="p-4">
          <button
            onClick={openAddModal}
            className="w-full py-2.5 px-4 rounded-xl bg-[#14181F] hover:bg-[#252B37] text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            <Plus className="w-4 h-4" weight="bold" />
            Ghi giao dịch
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-50/90 text-[#146C43] font-semibold'
                    : 'text-stone-600 hover:bg-stone-100/80 hover:text-[#14181F]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="w-5 h-5" weight={isActive ? 'duotone' : 'regular'} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-stone-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#14181F] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(user?.full_name)}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#14181F] truncate">{user?.full_name}</p>
              <p className="text-[11px] text-stone-400 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
          >
            <SignOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* NỘI DUNG CHÍNH */}
      <main className="flex-1 lg:ml-64 pb-24 lg:pb-10">
        {/* Header gọn trên Mobile giúp truy cập nhanh Ví tiền */}
        <header className="lg:hidden sticky top-0 z-20 bg-[#F6F6F3]/90 backdrop-blur-md border-b border-stone-200/70 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark size={28} />
            <span className="text-sm font-bold text-[#14181F]">Sổ Chi Tiêu</span>
          </div>
          <NavLink
            to="/wallets"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isActive
                  ? 'bg-[#14181F] text-white border-[#14181F]'
                  : 'bg-white text-stone-700 border-stone-200/80'
              }`
            }
          >
            <Wallet className="w-3.5 h-3.5" weight="duotone" />
            Ví tiền
          </NavLink>
        </header>

        <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
          <Outlet context={{ openAddModal, openEditModal, refreshKey, triggerRefresh }} />
        </div>
      </main>

      {/* BOTTOM NAVIGATION MOBILE (< 1024px) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-stone-200/80 z-30 px-2 py-1.5">
        <div className="grid grid-cols-5 items-center">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${
                isActive ? 'text-[#146C43]' : 'text-stone-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <SquaresFour className="w-5 h-5 mb-0.5" weight={isActive ? 'duotone' : 'regular'} />
                Tổng quan
              </>
            )}
          </NavLink>

          <NavLink
            to="/transactions"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${
                isActive ? 'text-[#146C43]' : 'text-stone-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Receipt className="w-5 h-5 mb-0.5" weight={isActive ? 'duotone' : 'regular'} />
                Sổ thu chi
              </>
            )}
          </NavLink>

          <div className="flex justify-center -mt-6">
            <button
              onClick={openAddModal}
              aria-label="Ghi giao dịch"
              className="w-13 h-13 rounded-full bg-[#14181F] hover:bg-[#252B37] text-white shadow-lg flex items-center justify-center border-4 border-[#F6F6F3] transition"
            >
              <Plus className="w-6 h-6" weight="bold" />
            </button>
          </div>

          <NavLink
            to="/budgets"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${
                isActive ? 'text-[#146C43]' : 'text-stone-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <ChartPieSlice className="w-5 h-5 mb-0.5" weight={isActive ? 'duotone' : 'regular'} />
                Ngân sách
              </>
            )}
          </NavLink>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${
                isActive ? 'text-[#146C43]' : 'text-stone-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <GearSix className="w-5 h-5 mb-0.5" weight={isActive ? 'duotone' : 'regular'} />
                Cài đặt
              </>
            )}
          </NavLink>
        </div>
      </nav>

      {/* MODAL THÊM / SỬA GIAO DỊCH DÙNG CHUNG TOÀN APP */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        editingTx={editingTx}
        onSuccess={triggerRefresh}
      />
    </div>
  )
}
