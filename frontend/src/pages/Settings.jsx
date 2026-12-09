import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, User, Lock, LogOut, Tags } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { authService } from '../services/authService'
import { categoryService } from '../services/categoryService'
import { CategoryIcon } from '../utils/categoryIcons'
import CategoryModal from '../components/CategoryModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'

export default function Settings() {
  const { user, logout, updateUser } = useAuth()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState('categories') // 'categories' | 'account'

  // State Quản lý danh mục
  const [catTypeFilter, setCatTypeFilter] = useState('expense')
  const [categories, setCategories] = useState([])
  const [isCatModalOpen, setIsCatModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [deletingCategory, setDeletingCategory] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // State Hồ sơ cá nhân
  const [fullName, setFullName] = useState(user?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  // State Đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const loadCategories = () => {
    categoryService
      .getAll()
      .then((list) => setCategories(list))
      .catch(() => toast.error('Không tải được danh mục'))
  }

  useEffect(() => {
    loadCategories()
  }, [])

  useEffect(() => {
    setFullName(user?.full_name || '')
  }, [user])

  const filteredCategories = categories.filter((c) => c.type === catTypeFilter)

  const handleDeleteCategory = async () => {
    if (!deletingCategory) return
    setDeleting(true)
    try {
      await categoryService.remove(deletingCategory.id)
      toast.success('Đã xóa danh mục cá nhân')
      setDeletingCategory(null)
      loadCategories()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa danh mục')
    } finally {
      setDeleting(false)
    }
  }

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

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-800">Danh mục & Cài đặt</h2>

      {/* Thanh chuyển tab */}
      <div className="flex gap-2 p-1 bg-white rounded-xl border border-slate-200 w-full sm:w-fit">
        <button
          onClick={() => setActiveTab('categories')}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${
            activeTab === 'categories' ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Tags className="w-4 h-4" />
          Quản lý danh mục
        </button>
        <button
          onClick={() => setActiveTab('account')}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${
            activeTab === 'account' ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <User className="w-4 h-4" />
          Tài khoản
        </button>
      </div>

      {/* TAB 1: QUẢN LÝ DANH MỤC */}
      {activeTab === 'categories' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                onClick={() => setCatTypeFilter('expense')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  catTypeFilter === 'expense' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500'
                }`}
              >
                Chi tiêu
              </button>
              <button
                onClick={() => setCatTypeFilter('income')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  catTypeFilter === 'income' ? 'bg-white text-green-600 shadow-sm' : 'text-slate-500'
                }`}
              >
                Thu nhập
              </button>
            </div>

            <button
              onClick={() => {
                setEditingCategory(null)
                setIsCatModalOpen(true)
              }}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              Thêm danh mục riêng
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredCategories.map((cat) => (
              <div key={cat.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: cat.color || '#64748B' }}
                  >
                    <CategoryIcon name={cat.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">{cat.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {cat.is_default ? 'Danh mục mặc định' : 'Danh mục cá nhân'}
                    </p>
                  </div>
                </div>

                {!cat.is_default && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setEditingCategory(cat)
                        setIsCatModalOpen(true)
                      }}
                      className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg"
                      title="Sửa"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeletingCategory(cat)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      title="Xóa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: TÀI KHOẢN & BẢO MẬT */}
      {activeTab === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Cập nhật hồ sơ */}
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
              className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition disabled:opacity-50"
            >
              {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </form>

          {/* Đổi mật khẩu */}
          <form
            onSubmit={handleChangePassword}
            className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center gap-2 text-slate-800 font-semibold">
              <Lock className="w-4 h-4 text-teal-600" />
              <h3>Đổi mật khẩu</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Mật khẩu hiện tại</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Mật khẩu mới</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Nhập lại mật khẩu mới</label>
              <input
                type="password"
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

          {/* Đăng xuất (hữu ích nhất khi dùng trên Mobile vì ẩn Sidebar) */}
          <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">Đăng xuất khỏi thiết bị</p>
              <p className="text-xs text-slate-500">Xóa phiên đăng nhập hiện tại trên trình duyệt này.</p>
            </div>
            <button
              onClick={handleLogout}
              className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 text-sm font-semibold flex items-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" />
              Đăng xuất
            </button>
          </div>
        </div>
      )}

      <CategoryModal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        editingCategory={editingCategory}
        onSuccess={loadCategories}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingCategory)}
        onClose={() => setDeletingCategory(null)}
        onConfirm={handleDeleteCategory}
        loading={deleting}
        title="Xóa danh mục?"
        message={`Bạn có chắc muốn xóa danh mục "${deletingCategory?.name}"? Chỉ có thể xóa danh mục chưa phát sinh giao dịch.`}
      />
    </div>
  )
}