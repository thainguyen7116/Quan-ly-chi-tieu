/**
 * ============================================================================
 * BudgetModal.jsx — Modal Thiết lập / Chỉnh sửa kế hoạch ngân sách tháng
 * ============================================================================
 * Luồng hoạt động:
 *  - Khi tạo mới: chỉ hiện các danh mục chi tiêu chưa đặt kế hoạch trong tháng đó
 *    (`availableCategories` lọc bỏ `existingCategoryIds`).
 *  - Khi người dùng đang gõ hạn mức: tính ngay `projectedTotal` (tổng kế hoạch cả tháng
 *    nếu lưu con số này) và đối chiếu trực tiếp với `monthlyIncome` (hoặc `totalBalance`
 *    nếu tháng chưa ghi thu nhập) để cảnh báo đỏ/vàng ngay trong form.
 *  - Sau khi lưu: nếu backend trả kèm `saved.warning` thì hiển thị toast cảnh báo,
 *    đồng thời gọi `onSuccess()` để trang Ngân sách tải lại số liệu.
 */

import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle } from 'lucide-react'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { CategoryBadge } from '../utils/categoryIcons'
import { formatVND } from '../utils/format'
import { budgetService } from '../services/budgetService'

export default function BudgetModal({
  isOpen,
  onClose,
  month,
  year,
  expenseCategories,
  existingCategoryIds,
  editingBudget,
  monthlyIncome = 0,
  totalLimit = 0,
  totalBalance = 0,
  onSuccess,
}) {
  // ==================== STATE ====================
  const [categoryId, setCategoryId] = useState('')       // ID danh mục chi tiêu đang chọn để đặt hạn mức
  const [amountLimit, setAmountLimit] = useState('')     // Hạn mức ngân sách người dùng đang nhập (VND)
  const [submitting, setSubmitting] = useState(false)    // Khóa nút Lưu trong khi chờ API xử lý

  // ==================== TÍNH TOÁN DẪN XUẤT (DANH MỤC KHẢ DỤNG) ====================
  // Ghi nhớ danh sách danh mục hợp lệ:
  //  - Chế độ sửa (`editingBudget`): giữ nguyên toàn bộ `expenseCategories` (không hiển thị bộ chọn).
  //  - Chế độ tạo mới: loại bỏ các danh mục đã có kế hoạch trong tháng (`existingCategoryIds`) để tránh trùng.
  const availableCategories = useMemo(
    () =>
      editingBudget
        ? expenseCategories
        : expenseCategories.filter((c) => !existingCategoryIds.includes(c.id)),
    [editingBudget, expenseCategories, existingCategoryIds]
  )

  // ==================== EFFECT ====================
  // Kích hoạt mỗi khi mở modal, đổi mục đang sửa hoặc danh sách danh mục khả dụng thay đổi:
  //  - Nếu đang sửa: điền sẵn `category_id` và `amount_limit` hiện tại.
  //  - Nếu tạo mới: chọn mặc định danh mục khả dụng đầu tiên và xóa trắng ô hạn mức.
  useEffect(() => {
    if (!isOpen) return
    if (editingBudget) {
      setCategoryId(editingBudget.category_id)
      setAmountLimit(editingBudget.amount_limit)
    } else {
      setCategoryId(availableCategories[0]?.id || '')
      setAmountLimit('')
    }
  }, [isOpen, editingBudget, availableCategories])

  // ==================== HÀM XỬ LÝ SỰ KIỆN ====================
  // Gửi biểu mẫu tạo hoặc cập nhật hạn mức ngân sách tháng:
  // Bước 1: Kiểm tra hạn mức > 0 và (nếu tạo mới) đã chọn danh mục chi tiêu.
  // Bước 2: Gọi `budgetService.update` (chỉ sửa số tiền) hoặc `budgetService.create` (kèm tháng/năm/danh mục).
  // Bước 3: Nếu backend trả kèm `saved.warning.message` (vd: vượt thu nhập tháng) -> bật toast cảnh báo đỏ;
  //         ngược lại hiển thị toast thành công bình thường.
  // Bước 4: Gọi `onSuccess()` để trang Ngân sách tải lại số liệu và đóng modal.
  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!amountLimit || Number(amountLimit) <= 0) {
      return toast.error('Vui lòng nhập hạn mức lớn hơn 0')
    }
    if (!editingBudget && !categoryId) {
      return toast.error('Vui lòng chọn danh mục chi tiêu')
    }

    setSubmitting(true)
    try {
      let saved
      if (editingBudget) {
        saved = await budgetService.update(editingBudget.id, { amount_limit: Number(amountLimit) })
      } else {
        saved = await budgetService.create({
          category_id: Number(categoryId),
          month,
          year,
          amount_limit: Number(amountLimit),
        })
      }

      if (saved?.warning?.message) {
        toast.error(`Đã lưu kế hoạch — Cảnh báo: ${saved.warning.message}`, { duration: 5000 })
      } else {
        toast.success(editingBudget ? 'Đã cập nhật hạn mức ngân sách' : 'Đã thiết lập ngân sách mới')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  // ==================== TÍNH TOÁN DẪN XUẤT (ĐỐI CHIẾU NGÂN SÁCH) ====================
  // Ép giá trị hạn mức đang nhập về kiểu số (0 nếu ô trống)
  const numericLimit = Number(amountLimit) || 0
  // Tổng hạn mức của các danh mục KHÁC trong tháng:
  // nếu đang sửa một ngân sách cũ, trừ `editingBudget.amount_limit` ra khỏi `totalLimit` để không tính lặp 2 lần
  const baseLimit = Math.max(0, totalLimit - (editingBudget?.amount_limit || 0))
  // `projectedTotal`: tổng kế hoạch cả tháng dự kiến nếu lưu hạn mức mới (`baseLimit + numericLimit`)
  const projectedTotal = baseLimit + numericLimit
  // `overIncome`: cờ cảnh báo ĐỎ khi tháng đã có thu nhập (> 0) và tổng kế hoạch vượt quá thu nhập tháng
  const overIncome = monthlyIncome > 0 && projectedTotal > monthlyIncome
  // `overBalance`: cờ cảnh báo VÀNG dùng làm phương án dự phòng khi tháng chưa ghi thu nhập (`monthlyIncome === 0`),
  // so sánh tổng kế hoạch với tổng số dư hiện có trên các ví (`totalBalance`)
  const overBalance = monthlyIncome === 0 && totalBalance > 0 && projectedTotal > totalBalance

  // ==================== GIAO DIỆN JSX ====================
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingBudget ? `Sửa ngân sách - ${editingBudget.category_name}` : `Kế hoạch ngân sách tháng ${month}/${year}`}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Khối 1: Ô nhập hạn mức dự kiến & banner đối chiếu trực tiếp với thu nhập / số dư */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-1">
            Hạn mức dự kiến
          </label>
          <CurrencyInput value={amountLimit} onChange={setAmountLimit} type="expense" />

          {/* Nhánh hiển thị theo thứ tự ưu tiên:
              1) Vượt thu nhập tháng (cảnh báo đỏ)
              2) Chưa có thu nhập nhưng vượt tổng số dư ví (cảnh báo vàng)
              3) Có thu nhập và nằm trong giới hạn (hiển thị số tiền còn lại sau kế hoạch)
              4) Chưa ghi nhận khoản thu nhập nào trong tháng */}
          {overIncome ? (
            /* Cảnh báo đỏ: tổng kế hoạch vượt thu nhập tháng */
            <div className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2 text-xs text-[#C93B3B] dark:text-[#F06A6A]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="tabular-nums">
                Tổng kế hoạch (<strong>{formatVND(projectedTotal)}</strong>) vượt thu nhập tháng (
                <strong>{formatVND(monthlyIncome)}</strong>) là{' '}
                <strong>{formatVND(projectedTotal - monthlyIncome)}</strong>
              </span>
            </div>
          ) : overBalance ? (
            /* Cảnh báo vàng: tổng kế hoạch vượt tổng số dư hiện có */
            <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="tabular-nums">
                Tổng kế hoạch (<strong>{formatVND(projectedTotal)}</strong>) vượt số dư hiện có (
                <strong>{formatVND(totalBalance)}</strong>)
              </span>
            </div>
          ) : monthlyIncome > 0 ? (
            /* Trạng thái an toàn: hiển thị thu nhập tháng và dư địa còn lại sau khi trừ tổng kế hoạch */
            <p className="mt-2.5 text-xs text-[#5E746C] dark:text-[#93ABA1] tabular-nums">
              Thu nhập tháng: <strong className="text-[#1F2E29] dark:text-[#E7F0EC]">{formatVND(monthlyIncome)}</strong>
              {' · '}Còn lại sau kế hoạch:{' '}
              <strong className="text-[#2D7A63] dark:text-[#5CC9A7]">
                {formatVND(monthlyIncome - projectedTotal)}
              </strong>
            </p>
          ) : (
            /* Trạng thái thông tin khi chưa có giao dịch thu nhập nào trong tháng */
            <p className="mt-2.5 text-xs text-[#6B8279] dark:text-[#8CA49A]">
              Chưa ghi khoản thu nhập nào trong tháng {month}/{year}
            </p>
          )}
        </div>

        {/* Khối 2: Lưới chọn danh mục chi tiêu (chỉ hiển thị khi tạo ngân sách mới) */}
        {!editingBudget && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 dark:text-[#93ABA1] uppercase mb-2">
              Chọn danh mục chi tiêu
            </label>
            {availableCategories.length === 0 ? (
              /* Thông báo khi mọi danh mục chi tiêu trong tháng đều đã có hạn mức */
              <p className="text-sm text-slate-500 dark:text-[#93ABA1] bg-slate-50 dark:bg-[#1A2723] p-3 rounded-xl">
                Tất cả danh mục chi tiêu đã được đặt ngân sách trong tháng này.
              </p>
            ) : (
              /* Lưới 3 cột hiển thị các danh mục chưa đặt ngân sách */
              <div className="grid grid-cols-3 gap-2">
                {availableCategories.map((cat) => {
                  const selected = Number(categoryId) === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`flex flex-col items-center justify-center px-2 py-2.5 rounded-xl border text-center transition ${
                        selected
                          ? 'border-[#14181F] dark:border-[#5CC9A7] bg-stone-100/80 dark:bg-[#1B332B] text-[#14181F] dark:text-[#E7F0EC]'
                          : 'border-stone-200 dark:border-[#253630] hover:bg-stone-50 dark:hover:bg-[#1B2823] text-stone-700 dark:text-[#C5D8D0]'
                      }`}
                    >
                      <div className="mb-1.5">
                        <CategoryBadge icon={cat.icon} color={cat.color} size="sm" />
                      </div>
                      <span className="text-xs font-medium leading-snug break-words">{cat.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Nút Lưu ngân sách (khóa khi đang gửi hoặc không còn danh mục nào để tạo mới) */}
        <button
          type="submit"
          disabled={submitting || (!editingBudget && availableCategories.length === 0)}
          className="w-full py-3 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white font-bold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu...' : editingBudget ? 'Lưu thay đổi' : 'Lưu ngân sách'}
        </button>
      </form>
    </Modal>
  )
}