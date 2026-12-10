import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import Modal from './ui/Modal'
import { CategoryIcon } from '../utils/categoryIcons'
import { categoryService } from '../services/categoryService'

const ICON_OPTIONS = [
  'utensils', 'coffee', 'shopping-bag', 'car', 'home', 'gamepad-2',
  'heart-pulse', 'book-open', 'gift', 'banknote', 'award', 'briefcase',
  'users', 'wallet', 'tag', 'more-horizontal',
]

const COLOR_OPTIONS = [
  '#EF4444', '#F97316', '#D97706', '#16A34A', '#0D9488',
  '#2563EB', '#6366F1', '#8B5CF6', '#EC4899', '#64748B',
]

export default function CategoryModal({ isOpen, onClose, editingCategory, onSuccess }) {
  const [name, setName] = useState('')
  const [type, setType] = useState('expense')
  const [icon, setIcon] = useState('tag')
  const [color, setColor] = useState('#0D9488')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (editingCategory) {
      setName(editingCategory.name)
      setType(editingCategory.type)
      setIcon(editingCategory.icon || 'tag')
      setColor(editingCategory.color || '#0D9488')
    } else {
      setName('')
      setType('expense')
      setIcon('tag')
      setColor('#0D9488')
    }
  }, [isOpen, editingCategory])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      return toast.error('Vui lòng nhập tên danh mục')
    }

    setSubmitting(true)
    try {
      const payload = { name: name.trim(), type, icon, color }
      if (editingCategory) {
        await categoryService.update(editingCategory.id, payload)
        toast.success('Đã cập nhật danh mục')
      } else {
        await categoryService.create(payload)
        toast.success('Đã tạo danh mục mới')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editingCategory ? 'Sửa danh mục cá nhân' : 'Tạo danh mục mới'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-[#1B2823] rounded-xl">
          <button
            type="button"
            onClick={() => setType('expense')}
            className={`py-2 rounded-lg text-sm font-semibold transition ${
              type === 'expense'
                ? 'bg-white dark:bg-[#253630] text-red-600 dark:text-[#F06A6A] shadow-sm'
                : 'text-slate-500 dark:text-[#93ABA1]'
            }`}
          >
            Chi tiêu
          </button>
          <button
            type="button"
            onClick={() => setType('income')}
            className={`py-2 rounded-lg text-sm font-semibold transition ${
              type === 'income'
                ? 'bg-white dark:bg-[#253630] text-green-600 dark:text-[#5CC9A7] shadow-sm'
                : 'text-slate-500 dark:text-[#93ABA1]'
            }`}
          >
            Thu nhập
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">Tên danh mục</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">Biểu tượng</label>
          <div className="grid grid-cols-8 gap-2">
            {ICON_OPTIONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setIcon(item)}
                className={`p-2 rounded-xl border flex items-center justify-center transition ${
                  icon === item
                    ? 'border-teal-600 dark:border-[#5CC9A7] bg-teal-50 dark:bg-[#183028] text-teal-700 dark:text-[#6EE7B7]'
                    : 'border-slate-200 dark:border-[#253630] text-slate-500 dark:text-[#93ABA1] hover:bg-slate-50 dark:hover:bg-[#1B2823]'
                }`}
              >
                <CategoryIcon name={item} className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">Màu sắc</label>
          <div className="flex flex-wrap gap-2.5">
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-7 h-7 rounded-full transition ${
                  color === c ? 'ring-2 ring-offset-2 ring-slate-800 dark:ring-white dark:ring-offset-[#141E1B] scale-110' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white font-bold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu...' : editingCategory ? 'Lưu thay đổi' : 'Tạo danh mục'}
        </button>
      </form>
    </Modal>
  )
}