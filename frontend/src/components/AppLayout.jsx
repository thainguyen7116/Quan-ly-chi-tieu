import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, ReceiptText, Wallet, PiggyBank, Settings, Plus, LogOut,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import TransactionModal from './TransactionModal'

const NAV_ITEMS = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard },
  { to: '/transactions', label: 'Sổ giao dịch', icon: ReceiptText },
  { to: '/wallets', label: 'Ví tiền', icon: Wallet },
  { to: '/budgets', label: 'Ngân sách', icon: PiggyBank },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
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
    <div className="min-h-screen bg-slate-50 flex">
      {/* SIDEBAR DESKTOP (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col w-60 bg-white border-r border-slate-200 fixed inset-y-0 left-0 z-30">
        <div className="p-5 border-b border-slate-100">
          <h1 className="text-xl font-bold text-teal-700">Sổ Chi Tiêu</h1>
          <p className="text-xs text-slate-400 mt-0.5">Quản lý tài chính cá nhân</p>
        </div>

        <div className="p-4">
          <button
            onClick={openAddModal}
            className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition"
          >
            <Plus className="w-5 h-5" />
            Thêm giao dịch
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-teal-50 text-teal-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* NỘI DUNG CHÍNH */}
      <main className="flex-1 lg:ml-60 pb-24 lg:pb-8">
        <div className="max-w-5xl mx-auto p-4 sm:p-6">
          <Outlet context={{ openAddModal, openEditModal, refreshKey, triggerRefresh }} />
        </div>
      </main>

      {/* BOTTOM NAVIGATION MOBILE (< 1024px) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 px-2 py-1.5">
        <div className="grid grid-cols-5 items-center">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${isActive ? 'text-teal-600' : 'text-slate-400'}`
            }
          >
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            Tổng quan
          </NavLink>

          <NavLink
            to="/transactions"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${isActive ? 'text-teal-600' : 'text-slate-400'}`
            }
          >
            <ReceiptText className="w-5 h-5 mb-0.5" />
            Sổ thu chi
          </NavLink>

          {/* Nút tròn '+' nổi ở giữa */}
          <div className="flex justify-center -mt-6">
            <button
              onClick={openAddModal}
              className="w-13 h-13 rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-lg flex items-center justify-center border-4 border-slate-50"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          <NavLink
            to="/budgets"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${isActive ? 'text-teal-600' : 'text-slate-400'}`
            }
          >
            <PiggyBank className="w-5 h-5 mb-0.5" />
            Ngân sách
          </NavLink>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex flex-col items-center py-1 text-[11px] font-medium ${isActive ? 'text-teal-600' : 'text-slate-400'}`
            }
          >
            <Settings className="w-5 h-5 mb-0.5" />
            Cài đặt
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