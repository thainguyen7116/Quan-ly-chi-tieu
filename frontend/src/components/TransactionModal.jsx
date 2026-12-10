import { useEffect, useState, useRef } from 'react'
import toast from 'react-hot-toast'
import { Calendar, Plus, X } from 'lucide-react'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { CategoryBadge } from '../utils/categoryIcons'
import { getTodayISO } from '../utils/format'
import { walletService } from '../services/walletService'
import { categoryService } from '../services/categoryService'
import { transactionService } from '../services/transactionService'

const CUSTOM_CATEGORY_COLORS = [
  '#0D9488',
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
]

const formatDisplayDate = (isoDate) => {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

export default function TransactionModal({ isOpen, onClose, editingTx, onSuccess }) {
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [walletId, setWalletId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(getTodayISO())
  const [note, setNote] = useState('')

  const [wallets, setWallets] = useState([])
  const [categories, setCategories] = useState([])
  const [submitting, setSubmitting] = useState(false)

  // State thêm mục chi tiêu riêng
  const [showAddCategory, setShowAddCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryColor, setNewCategoryColor] = useState(CUSTOM_CATEGORY_COLORS[0])
  const [creatingCategory, setCreatingCategory] = useState(false)

  const dateInputRef = useRef(null)
  const noteInputRef = useRef(null)
  const newCategoryInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    Promise.all([walletService.getAll(), categoryService.getAll()])
      .then(([walletData, catData]) => {
        setShowAddCategory(false)
        setNewCategoryName('')
        setNewCategoryColor(CUSTOM_CATEGORY_COLORS[0])
        setWallets(walletData.wallets)
        setCategories(catData)

        if (editingTx) {
          setType(editingTx.type)
          setAmount(editingTx.amount)
          setWalletId(editingTx.wallet_id)
          setCategoryId(editingTx.category_id)
          setDate(editingTx.transaction_date)
          setNote(editingTx.note || '')
        } else {
          setType('expense')
          setAmount('')
          setWalletId(walletData.wallets[0]?.id || '')
          const firstExpenseCat = catData.find((c) => c.type === 'expense')
          setCategoryId(firstExpenseCat?.id || '')
          setDate(getTodayISO())
          setNote('')
        }
      })
      .catch(() => toast.error('Không tải được danh sách ví và danh mục'))
  }, [isOpen, editingTx])

  useEffect(() => {
    if (showAddCategory) {
      newCategoryInputRef.current?.focus()
    }
  }, [showAddCategory])

  const filteredCategories = categories.filter((c) => c.type === type)
  const selectedCategory = filteredCategories.find((c) => c.id === Number(categoryId))
  const isOtherExpense = type === 'expense' && selectedCategory?.name === 'Chi tiêu khác'

  const handleSwitchType = (newType) => {
    setType(newType)
    setShowAddCategory(false)
    const firstCat = categories.find((c) => c.type === newType)
    setCategoryId(firstCat?.id || '')
  }

  const handleSelectCategory = (cat) => {
    setCategoryId(cat.id)
    if (type === 'expense' && cat.name === 'Chi tiêu khác' && !note.trim()) {
      setTimeout(() => noteInputRef.current?.focus(), 0)
    }
  }

  const handleCreateCategory = async () => {
    const trimmed = newCategoryName.trim()
    if (!trimmed) {
      return toast.error('Vui lòng nhập tên mục chi tiêu')
    }

    setCreatingCategory(true)
    try {
      const created = await categoryService.create({
        name: trimmed,
        type: 'expense',
        icon: 'tag',
        color: newCategoryColor,
      })
      setCategories((prev) => [...prev, created])
      setCategoryId(created.id)
      setNewCategoryName('')
      setShowAddCategory(false)
      toast.success(`Đã thêm mục "${created.name}"`)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thêm được mục chi tiêu')
    } finally {
      setCreatingCategory(false)
    }
  }

  const handleDeleteCategory = async (e, cat) => {
    e.stopPropagation()
    try {
      await categoryService.remove(cat.id)
      const nextList = categories.filter((c) => c.id !== cat.id)
      setCategories(nextList)
      if (Number(categoryId) === cat.id) {
        const fallback = nextList.find((c) => c.type === type)
        setCategoryId(fallback?.id || '')
      }
      toast.success(`Đã xóa mục "${cat.name}"`)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không xóa được mục này')
    }
  }

  const handleOpenDatePicker = () => {
    if (dateInputRef.current?.showPicker) {
      dateInputRef.current.showPicker()
    } else {
      dateInputRef.current?.focus()
      dateInputRef.current?.click()
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!amount || Number(amount) <= 0) {
      return toast.error('Vui lòng nhập số tiền lớn hơn 0')
    }
    if (!walletId || !categoryId) {
      return toast.error('Vui lòng chọn ví và danh mục')
    }

    setSubmitting(true)
    try {
      const payload = {
        type,
        amount: Number(amount),
        wallet_id: Number(walletId),
        category_id: Number(categoryId),
        transaction_date: date,
        note,
      }

      if (editingTx) {
        await transactionService.update(editingTx.id, payload)
        toast.success('Đã cập nhật giao dịch')
      } else {
        await transactionService.create(payload)
        toast.success('Đã lưu giao dịch')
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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingTx ? 'Sửa giao dịch' : 'Thêm giao dịch'}
      maxWidthClass="sm:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Chọn Chi tiêu hoặc Thu nhập */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-[#1B2823] rounded-xl">
          <button
            type="button"
            onClick={() => handleSwitchType('expense')}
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
            onClick={() => handleSwitchType('income')}
            className={`py-2 rounded-lg text-sm font-semibold transition ${
              type === 'income'
                ? 'bg-white dark:bg-[#253630] text-green-600 dark:text-[#5CC9A7] shadow-sm'
                : 'text-slate-500 dark:text-[#93ABA1]'
            }`}
          >
            Thu nhập
          </button>
        </div>

        {/* Nhập số tiền */}
        <CurrencyInput value={amount} onChange={setAmount} type={type} />

        {/* Danh mục - hiển thị đầy đủ toàn bộ tên */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">
            Danh mục
          </label>
          <div className="grid grid-cols-3 gap-2">
            {filteredCategories.map((cat) => {
              const selected = Number(categoryId) === cat.id
              return (
                <div key={cat.id} className="relative group">
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={`w-full h-full min-h-[78px] flex flex-col items-center justify-center px-2 py-2.5 rounded-xl border text-center transition ${
                      selected
                        ? 'border-[#14181F] dark:border-[#5CC9A7] bg-stone-100/80 dark:bg-[#1B332B] text-[#14181F] dark:text-[#E7F0EC]'
                        : 'border-stone-200 dark:border-[#253630] hover:bg-stone-50 dark:hover:bg-[#1B2823] text-stone-700 dark:text-[#C5D8D0]'
                    }`}
                  >
                    <div className="mb-1.5">
                      <CategoryBadge icon={cat.icon} color={cat.color} size="sm" />
                    </div>
                    <span className="text-xs font-medium leading-snug break-words">
                      {cat.name}
                    </span>
                  </button>

                  {cat.is_default === 0 && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteCategory(e, cat)}
                      title="Xóa mục này"
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-white/90 dark:bg-[#141E1B]/90 text-slate-400 hover:text-red-600 dark:hover:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/50 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )
            })}

            {/* Nút tự thêm mục chi tiêu mới */}
            {type === 'expense' && (
              <button
                type="button"
                onClick={() => setShowAddCategory((prev) => !prev)}
                className={`min-h-[76px] flex flex-col items-center justify-center px-2 py-2.5 rounded-xl border border-dashed text-center transition ${
                  showAddCategory
                    ? 'border-teal-600 dark:border-[#5CC9A7] bg-teal-50 dark:bg-[#183028] text-teal-700 dark:text-[#6EE7B7]'
                    : 'border-slate-300 dark:border-[#2F443D] hover:border-teal-500 hover:bg-slate-50 dark:hover:bg-[#1B2823] text-slate-600 dark:text-[#A5BBB2]'
                }`}
              >
                <div className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-[#1D2C27] text-teal-600 dark:text-[#5CC9A7] mb-1.5 shrink-0">
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-xs font-medium leading-snug">Thêm mục chi</span>
              </button>
            )}
          </div>

          {/* Form nhập mục chi tiêu mới theo ý người dùng */}
          {type === 'expense' && showAddCategory && (
            <div className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1A2723] border border-slate-200 dark:border-[#253630] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-[#D9E8E2]">
                  Thêm nội dung chi tiêu riêng
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCategory(false)
                    setNewCategoryName('')
                  }}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-[#E7F0EC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  ref={newCategoryInputRef}
                  type="text"
                  maxLength={40}
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleCreateCategory()
                    }
                  }}
                  placeholder="Nhập tên mục chi tiêu..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  disabled={creatingCategory}
                  onClick={handleCreateCategory}
                  className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition disabled:opacity-50 shrink-0"
                >
                  {creatingCategory ? 'Đang thêm...' : 'Thêm'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-[#93ABA1]">Màu:</span>
                <div className="flex items-center gap-1.5">
                  {CUSTOM_CATEGORY_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewCategoryColor(color)}
                      className={`w-5 h-5 rounded-full transition ${
                        newCategoryColor === color ? 'ring-2 ring-offset-1 ring-slate-700 dark:ring-white dark:ring-offset-[#1A2723]' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Chọn Ví & Ngày */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
              Ví tiền
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-slate-800 dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
              Ngày
            </label>
            <div
              onClick={handleOpenDatePicker}
              className="relative flex items-center justify-between w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] text-sm text-slate-800 dark:text-[#E7F0EC] bg-white dark:bg-[#101815] cursor-pointer hover:border-teal-600 tabular-nums"
            >
              <span>{formatDisplayDate(date)}</span>
              <Calendar className="w-4 h-4 text-slate-400 dark:text-[#8CA49A]" />
              <input
                ref={dateInputRef}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="sr-only"
              />
            </div>
          </div>
        </div>

        {/* Ghi chú / Nội dung chi tiêu */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
            {isOtherExpense ? 'Nội dung chi tiêu' : 'Ghi chú'}
          </label>
          <input
            ref={noteInputRef}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isOtherExpense ? 'Nhập nội dung bạn đã chi...' : ''}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm dark:text-[#E7F0EC] focus:outline-none focus:border-teal-600"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white font-bold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu...' : editingTx ? 'Lưu thay đổi' : 'Lưu giao dịch'}
        </button>
      </form>
    </Modal>
  )
}