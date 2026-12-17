/**
 * ============================================================================
 * TransactionModal.jsx — Modal Ghi mới / Chỉnh sửa giao dịch Thu & Chi
 * ============================================================================
 * Luồng hoạt động chính:
 *  1. Khi mở modal (`isOpen`), tải song song danh sách Ví và Danh mục.
 *     - Nếu có `editingTx`: điền sẵn dữ liệu cũ vào form.
 *     - Nếu thêm mới: mặc định chọn Chi tiêu, ví đầu tiên, danh mục đầu tiên và hôm nay.
 *  2. Mỗi khi đổi `date`, tải kế hoạch ngân sách của tháng/năm đó (`budgetService.getAll`)
 *     để tính `liveBudgetPreview` — cảnh báo ngay khi người dùng đang gõ số tiền.
 *  3. Hỗ trợ thêm/xóa nhanh danh mục chi tiêu riêng ngay trong modal mà không cần rời trang.
 *  4. Khi bấm Lưu:
 *     - Gọi `transactionService.create` hoặc `.update`.
 *     - Kiểm tra `saved.alerts` (`budgetAlert`, `incomeAlert`) do backend trả về
 *       để bật toast cảnh báo nếu vượt kế hoạch tháng hoặc vượt thu nhập.
 *     - Gọi `onSuccess()` (tức `triggerRefresh` của AppLayout) để mọi màn hình tự đồng bộ.
 */

import { useEffect, useState, useRef } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, Calendar, Plus, X } from 'lucide-react'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { CategoryBadge } from '../utils/categoryIcons'
import { formatVND, getTodayISO } from '../utils/format'
import { walletService } from '../services/walletService'
import { categoryService } from '../services/categoryService'
import { transactionService } from '../services/transactionService'
import { budgetService } from '../services/budgetService'

// ==================== HẰNG SỐ & HÀM PHỤ ====================

// Bảng 8 màu gợi ý khi người dùng tự tạo nhanh một mục chi tiêu riêng ngay trong modal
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

// Chuyển chuỗi ngày chuẩn ISO (`YYYY-MM-DD`) sang định dạng hiển thị Việt Nam (`DD/MM/YYYY`)
const formatDisplayDate = (isoDate) => {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

// Trả về chuỗi ISO `YYYY-MM-DD` lệch `daysOffset` ngày so với hôm nay (0 = hôm nay, -1 = hôm qua, -2 = hôm kia)
const getOffsetISO = (daysOffset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + daysOffset)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function TransactionModal({ isOpen, onClose, editingTx, onSuccess }) {
  // ==================== STATE & REF ====================

  // Các trường dữ liệu chính của biểu mẫu giao dịch
  const [type, setType] = useState('expense')            // Loại giao dịch: 'expense' (Chi tiêu) hoặc 'income' (Thu nhập)
  const [amount, setAmount] = useState('')               // Số tiền giao dịch (số nguyên VND hoặc chuỗi rỗng khi chưa nhập)
  const [walletId, setWalletId] = useState('')           // ID ví tiền áp dụng cho giao dịch
  const [categoryId, setCategoryId] = useState('')       // ID danh mục thu/chi đang được chọn
  const [date, setDate] = useState(getTodayISO())        // Ngày giao dịch theo định dạng ISO `YYYY-MM-DD`
  const [note, setNote] = useState('')                   // Ghi chú hoặc nội dung chi tiết cho giao dịch

  // Dữ liệu tham chiếu tải từ backend và cờ trạng thái gửi form
  const [wallets, setWallets] = useState([])             // Danh sách ví của người dùng
  const [categories, setCategories] = useState([])       // Toàn bộ danh mục (cả mặc định lẫn cá nhân)
  const [monthBudgets, setMonthBudgets] = useState([])   // Danh sách hạn mức ngân sách của tháng tương ứng với `date`
  const [submitting, setSubmitting] = useState(false)    // Khóa nút Lưu trong lúc chờ API tạo/cập nhật phản hồi

  // Nhóm state phục vụ form tạo nhanh mục chi tiêu cá nhân ngay trong modal
  const [showAddCategory, setShowAddCategory] = useState(false)                   // Bật/tắt khung thêm mục chi tiêu riêng
  const [newCategoryName, setNewCategoryName] = useState('')                      // Tên mục chi tiêu mới đang nhập
  const [newCategoryColor, setNewCategoryColor] = useState(CUSTOM_CATEGORY_COLORS[0]) // Màu huy hiệu của mục mới
  const [creatingCategory, setCreatingCategory] = useState(false)                 // Trạng thái đang gọi API tạo danh mục

  // Các ref thao tác trực tiếp với DOM
  const dateInputRef = useRef(null)        // Trỏ tới `<input type="date">` ẩn để gọi `.showPicker()` khi bấm vào ô ngày
  const noteInputRef = useRef(null)        // Trỏ tới ô ghi chú để tự focus khi chọn danh mục "Chi tiêu khác"
  const newCategoryInputRef = useRef(null) // Trỏ tới ô nhập tên mục chi tiêu mới để tự focus khi mở khung thêm

  // ==================== EFFECT ====================

  // Effect 1: Kích hoạt mỗi khi mở modal (`isOpen`) hoặc đổi giao dịch cần sửa (`editingTx`).
  // Bước 1: Gọi song song API lấy danh sách Ví và Danh mục.
  // Bước 2: Reset trạng thái khung tạo mục chi nhanh và nạp danh sách mới vào state.
  // Bước 3: Nếu có `editingTx` -> điền sẵn dữ liệu cũ để chỉnh sửa; ngược lại -> đặt giá trị mặc định cho giao dịch mới.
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
          // Chế độ chỉnh sửa: đổ toàn bộ thông tin từ bản ghi cũ lên form
          setType(editingTx.type)
          setAmount(editingTx.amount)
          setWalletId(editingTx.wallet_id)
          setCategoryId(editingTx.category_id)
          setDate(editingTx.transaction_date)
          setNote(editingTx.note || '')
        } else {
          // Chế độ thêm mới: mặc định là Chi tiêu, ví đầu tiên, danh mục chi đầu tiên và ngày hôm nay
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

  // Effect 2: Kích hoạt khi modal đang mở và người dùng thay đổi ngày giao dịch (`date`).
  // Tách năm (`y`) và tháng (`m`) từ chuỗi `YYYY-MM-DD`, gọi `budgetService.getAll(m, y)`
  // để lấy toàn bộ kế hoạch ngân sách của tháng đó phục vụ tính `liveBudgetPreview`.
  useEffect(() => {
    if (!isOpen || !date) return
    const [yStr, mStr] = date.split('-')
    const y = Number(yStr)
    const m = Number(mStr)
    if (!y || !m) return
    budgetService
      .getAll(m, y)
      .then((bData) => setMonthBudgets(bData?.budgets || []))
      .catch(() => setMonthBudgets([]))
  }, [isOpen, date])

  // Effect 3: Tự động đưa con trỏ vào ô nhập tên ngay khi khung "Thêm mục chi tiêu riêng" mở ra
  useEffect(() => {
    if (showAddCategory) {
      newCategoryInputRef.current?.focus()
    }
  }, [showAddCategory])

  // ==================== TÍNH TOÁN DẪN XUẤT ====================

  // Lọc danh mục theo tab hiện tại ('expense' hoặc 'income')
  const filteredCategories = categories.filter((c) => c.type === type)
  // Tìm object danh mục đang được chọn để lấy tên hiển thị và kiểm tra điều kiện đặc biệt
  const selectedCategory = filteredCategories.find((c) => c.id === Number(categoryId))
  // Cờ nhận biết danh mục "Chi tiêu khác" để đổi nhãn ô ghi chú thành "Nội dung chi tiêu"
  const isOtherExpense = type === 'expense' && selectedCategory?.name === 'Chi tiêu khác'

  // Tìm bản ghi kế hoạch ngân sách ứng với danh mục chi tiêu đang chọn (chỉ áp dụng cho Chi tiêu)
  const activeBudget =
    type === 'expense'
      ? monthBudgets.find((b) => Number(b.category_id) === Number(categoryId))
      : null

  // Tính toán đối chiếu ngân sách trực tiếp (`liveBudgetPreview`) ngay khi người dùng gõ số tiền:
  //  - `inputAmt`: số tiền đang nhập trong form (mặc định 0 nếu trống).
  //  - `isSameEditingBudget`: kiểm tra có đang sửa một giao dịch chi tiêu cũ nằm cùng danh mục & cùng tháng (YYYY-MM) hay không.
  //  - `baseSpent`: tổng đã chi trước đó của danh mục. Nếu đang sửa đúng giao dịch thuộc ngân sách này,
  //    phải trừ `editingTx.amount` ra khỏi `activeBudget.spent` trước để tránh cộng đúp hai lần.
  //  - `projectedSpent`: tổng chi dự kiến sau khi lưu khoản đang nhập (`baseSpent + inputAmt`).
  //  - `projectedPct`: phần trăm sử dụng hạn mức làm tròn 1 chữ số thập phân (`Math.round(... * 1000) / 10`).
  //  - `diff`: phần còn lại so với hạn mức (`limit - projectedSpent`; âm nghĩa là đã vượt ngân sách).
  //  - `level`: mức cảnh báo ('exceeded' nếu vượt 100%, 'warning' nếu từ 70% trở lên, ngược lại 'safe').
  const liveBudgetPreview = (() => {
    if (!activeBudget) return null
    const inputAmt = Number(amount) || 0
    const isSameEditingBudget =
      editingTx &&
      editingTx.type === 'expense' &&
      Number(editingTx.category_id) === Number(categoryId) &&
      editingTx.transaction_date?.slice(0, 7) === date?.slice(0, 7)
    const baseSpent = Math.max(0, activeBudget.spent - (isSameEditingBudget ? editingTx.amount : 0))
    const projectedSpent = baseSpent + inputAmt
    const projectedPct = Math.round((projectedSpent / activeBudget.amount_limit) * 1000) / 10
    const diff = activeBudget.amount_limit - projectedSpent
    return {
      limit: activeBudget.amount_limit,
      currentSpent: baseSpent,
      projectedSpent,
      projectedPct,
      diff,
      level: projectedSpent > activeBudget.amount_limit ? 'exceeded' : projectedPct >= 70 ? 'warning' : 'safe',
    }
  })()

  // ==================== HÀM XỬ LÝ SỰ KIỆN ====================

  // Chuyển tab giữa 'expense' (Chi tiêu) và 'income' (Thu nhập):
  // đóng khung thêm mục chi nhanh (nếu đang mở) và tự chọn danh mục đầu tiên thuộc loại mới
  const handleSwitchType = (newType) => {
    setType(newType)
    setShowAddCategory(false)
    const firstCat = categories.find((c) => c.type === newType)
    setCategoryId(firstCat?.id || '')
  }

  // Chọn một danh mục trên lưới: cập nhật `categoryId`, đồng thời nếu chọn "Chi tiêu khác"
  // mà chưa có ghi chú thì tự động focus sang ô ghi chú để nhắc người dùng ghi rõ nội dung
  const handleSelectCategory = (cat) => {
    setCategoryId(cat.id)
    if (type === 'expense' && cat.name === 'Chi tiêu khác' && !note.trim()) {
      setTimeout(() => noteInputRef.current?.focus(), 0)
    }
  }

  // Tạo nhanh danh mục chi tiêu cá nhân ngay trong modal:
  // Bước 1: Kiểm tra tên không rỗng -> khóa nút tạo (`creatingCategory = true`).
  // Bước 2: Gọi `categoryService.create` với icon mặc định `'tag'` và màu đang chọn.
  // Bước 3: Nối danh mục vừa tạo vào danh sách, tự động chọn luôn nó, reset form nhỏ và đóng khung.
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

  // Xóa một danh mục cá nhân (`is_default === 0`) ngay trên thẻ danh mục:
  // Bước 1: `e.stopPropagation()` để ngăn click nút `X` kích hoạt chọn danh mục phía sau.
  // Bước 2: Gọi API xóa và loại mục đó khỏi state `categories`.
  // Bước 3: Nếu mục vừa xóa đang được chọn thì tự chuyển sang danh mục khả dụng đầu tiên cùng loại.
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

  // Mở bộ chọn lịch trên trình duyệt desktop; trên iOS/Android Safari chạm thẳng vào input phủ toàn ô sẽ tự mở lịch gốc
  const handleDateInputClick = (e) => {
    try {
      e.currentTarget.showPicker?.()
    } catch {
      // Bỏ qua trên các trình duyệt không cho gọi showPicker (iOS tự mở lịch sẵn)
    }
  }

  // Gửi biểu mẫu tạo mới hoặc cập nhật giao dịch:
  // Bước 1: Validate số tiền (> 0), ví và danh mục bắt buộc.
  // Bước 2: Chuẩn hóa payload sang kiểu số và gọi API `update` (nếu có `editingTx`) hoặc `create`.
  // Bước 3: Đọc `saved.alerts` từ backend và hiển thị toast theo thứ tự ưu tiên cảnh báo.
  // Bước 4: Gọi `onSuccess()` để các màn hình đồng bộ lại dữ liệu rồi đóng modal.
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

      let saved
      if (editingTx) {
        saved = await transactionService.update(editingTx.id, payload)
      } else {
        saved = await transactionService.create(payload)
      }

      // Ưu tiên hiển thị cảnh báo theo mức độ nghiêm trọng từ backend:
      // 1) Vượt ngân sách danh mục -> 2) Sắp chạm ngân sách (>=70%) -> 3) Tổng chi vượt thu nhập -> 4) Bình thường
      const budgetAlert = saved?.alerts?.budgetAlert
      const incomeAlert = saved?.alerts?.incomeAlert
      const baseActionText = editingTx ? 'Đã cập nhật giao dịch' : 'Đã lưu giao dịch'

      if (budgetAlert?.level === 'exceeded') {
        const periodTxt = budgetAlert.period || 'tháng'
        const overText =
          budgetAlert.overAmount > 0
            ? `vượt kế hoạch ${periodTxt} ${formatVND(budgetAlert.overAmount)} (${budgetAlert.percentage}%)`
            : `đạt 100% kế hoạch ${periodTxt}`
        toast.error(`${baseActionText} — Cảnh báo: "${budgetAlert.categoryName}" ${overText}`, {
          duration: 5500,
        })
      } else if (budgetAlert?.level === 'warning') {
        const periodTxt = budgetAlert.period || 'tháng'
        toast(
          `${baseActionText} — "${budgetAlert.categoryName}" đã dùng ${budgetAlert.percentage}% kế hoạch ${periodTxt} (còn ${formatVND(budgetAlert.remaining)})`,
          {
            icon: '⚠️',
            duration: 4500,
          }
        )
      } else if (incomeAlert?.level === 'exceeded') {
        toast.error(
          `${baseActionText} — Cảnh báo: tổng chi tháng đã vượt thu nhập ${formatVND(incomeAlert.overAmount)}`,
          { duration: 5000 }
        )
      } else {
        toast.success(baseActionText)
      }

      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  // ==================== GIAO DIỆN JSX ====================
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingTx ? 'Sửa giao dịch' : 'Thêm giao dịch'}
      maxWidthClass="sm:max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Khối 1: Bộ chuyển đổi loại giao dịch (Chi tiêu / Thu nhập) */}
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

        {/* Khối 2: Ô nhập số tiền & thanh cảnh báo đối chiếu ngân sách trực tiếp */}
        <div>
          <CurrencyInput value={amount} onChange={setAmount} type={type} />

          {/* Banner xem trước ảnh hưởng lên kế hoạch tháng (đổi màu đỏ/vàng/xám theo `liveBudgetPreview.level`) */}
          {liveBudgetPreview && (
            <div
              className={`mt-3 p-2.5 rounded-xl border text-xs flex items-start gap-2 tabular-nums ${
                liveBudgetPreview.level === 'exceeded'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-[#C93B3B] dark:text-[#F06A6A]'
                  : liveBudgetPreview.level === 'warning'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
                  : 'bg-[#F4F9F6] dark:bg-[#192622] border-[#DCE7E2] dark:border-[#253630] text-[#5E746C] dark:text-[#93ABA1]'
              }`}
            >
              {/* Chỉ hiện icon tam giác cảnh báo khi đạt ngưỡng warning (>= 70%) hoặc exceeded (> 100%) */}
              {liveBudgetPreview.level !== 'safe' && (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>
                {liveBudgetPreview.level === 'exceeded' ? (
                  <>
                    Khoản này làm <strong>{selectedCategory?.name}</strong> vượt kế hoạch tháng{' '}
                    <strong>{formatVND(Math.abs(liveBudgetPreview.diff))}</strong> (
                    {liveBudgetPreview.projectedPct}%)
                  </>
                ) : liveBudgetPreview.level === 'warning' ? (
                  <>
                    Sau khoản này <strong>{selectedCategory?.name}</strong> đạt{' '}
                    <strong>{liveBudgetPreview.projectedPct}%</strong> kế hoạch (còn{' '}
                    <strong>{formatVND(liveBudgetPreview.diff)}</strong>)
                  </>
                ) : (
                  <>
                    Kế hoạch <strong>{selectedCategory?.name}</strong>: đã chi{' '}
                    <strong>{formatVND(liveBudgetPreview.currentSpent)}</strong> /{' '}
                    {formatVND(liveBudgetPreview.limit)}
                  </>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Khối 3: Lưới chọn danh mục (3 cột, hiển thị đủ tên) + tạo/xóa nhanh mục chi tiêu cá nhân */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">
            Danh mục
          </label>
          <div className="grid grid-cols-3 gap-2">
            {filteredCategories.map((cat) => {
              const selected = Number(categoryId) === cat.id
              return (
                <div key={cat.id} className="relative group">
                  {/* Nút chọn danh mục */}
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

                  {/* Nút `X` góc trên-phải: chỉ hiện cho danh mục do người dùng tự tạo (`is_default === 0`) */}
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

            {/* Ô nét đứt bật/tắt khung thêm mục chi tiêu mới (chỉ hiện ở tab Chi tiêu) */}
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

          {/* Khung phụ tạo nhanh mục chi tiêu cá nhân (hỗ trợ nhấn Enter mà không submit form cha) */}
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

              {/* Ô nhập tên + nút Thêm mục mới */}
              <div className="flex gap-2">
                <input
                  ref={newCategoryInputRef}
                  type="text"
                  maxLength={40}
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    // Chặn Enter submit form giao dịch cha; thay vào đó thực thi tạo mục chi tiêu mới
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

              {/* Dải chọn màu sắc cho huy hiệu danh mục mới */}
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

        {/* Khối 4: Chọn Ví tiền & Ngày giao dịch */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            {/* Select chọn ví nguồn / ví nhận */}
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

            {/* Ô chọn ngày hiển thị dạng `DD/MM/YYYY`, phủ `<input type="date">` trong suốt toàn ô để bấm chọn mượt trên cả iPhone/Android/PC */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
                Ngày
              </label>
              <div className="relative flex items-center justify-between w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3E37] text-sm text-slate-800 dark:text-[#E7F0EC] bg-white dark:bg-[#101815] cursor-pointer hover:border-teal-600 focus-within:border-teal-600 tabular-nums">
                <span>{formatDisplayDate(date)}</span>
                <Calendar className="w-4 h-4 text-slate-400 dark:text-[#8CA49A] shrink-0" />
                <input
                  ref={dateInputRef}
                  type="date"
                  aria-label="Chọn ngày giao dịch"
                  value={date}
                  onClick={handleDateInputClick}
                  onChange={(e) => {
                    if (e.target.value) setDate(e.target.value)
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Phím chọn nhanh ngày: Hôm nay / Hôm qua / Hôm kia để ghi bù chỉ với 1 chạm */}
          <div className="flex items-center justify-end gap-1.5">
            {[
              { label: 'Hôm nay', value: getOffsetISO(0) },
              { label: 'Hôm qua', value: getOffsetISO(-1) },
              { label: 'Hôm kia', value: getOffsetISO(-2) },
            ].map((item) => {
              const active = date === item.value
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setDate(item.value)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                    active
                      ? 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] border-[#2D7A63]/40 dark:border-[#5CC9A7]/40'
                      : 'bg-slate-50 dark:bg-[#192622] text-slate-500 dark:text-[#93ABA1] border-slate-200 dark:border-[#253630] hover:border-teal-500'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Khối 5: Ô nhập Ghi chú (tự đổi nhãn thành "Nội dung chi tiêu" khi chọn mục Chi tiêu khác) */}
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

        {/* Nút xác nhận gửi biểu mẫu (vô hiệu hóa khi đang gọi API) */}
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