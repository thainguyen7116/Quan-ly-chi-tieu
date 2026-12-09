import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus, Pencil, Trash2, ArrowLeft } from 'lucide-react'
import { categoryService } from '../services/categoryService'
import { CategoryIcon } from '../utils/categoryIcons'
import CategoryModal from '../components/CategoryModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'

export default function Categories() {
  const [catTypeFilter, setCatTypeFilter] = useState('expense')
  const [categories, setCategories] = useState([])
  const [isCatModalOpen, setIsCatModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [deletingCategory, setDeletingCategory] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadCategories = () => {
    categoryService
      .getAll()
      .then((list) => setCategories(list))
      .catch(() => toast.error('Không tải được danh mục'))
  }

  useEffect(() => {
    loadCategories()
  }, [])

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/transactions"
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="Quay lại Sổ giao dịch"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h2 className="text-xl font-bold text-slate-800">Quản lý danh mục</h2>
        </div>

        <button
          onClick={() => {
            setEditingCategory(null)
            setIsCatModalOpen(true)
          }}
          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center gap-1.5 transition"
        >
          <Plus className="w-4 h-4" />
          Thêm danh mục riêng
        </button>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex gap-2 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            onClick={() => setCatTypeFilter('expense')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
              catTypeFilter === 'expense' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500'
            }`}
          >
            Chi tiêu
          </button>
          <button
            onClick={() => setCatTypeFilter('income')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition ${
              catTypeFilter === 'income' ? 'bg-white text-green-600 shadow-sm' : 'text-slate-500'
            }`}
          >
            Thu nhập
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
                  <p className="text-sm font-semibold text-slate-800 leading-snug break-words">
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {cat.is_default ? 'Mặc định' : 'Tự tạo'}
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
