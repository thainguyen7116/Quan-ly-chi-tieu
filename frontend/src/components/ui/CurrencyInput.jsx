/**
 * ============================================================================
 * CurrencyInput.jsx — Ô nhập số tiền VNĐ có định dạng trực tiếp & nút chọn nhanh
 * ============================================================================
 * Luồng xử lý:
 *  - Hiển thị giá trị đã format dấu chấm hàng nghìn (VD: `150.000`).
 *  - Khi gõ, lọc bỏ mọi ký tự không phải số (`\D`), trả về giá trị số nguyên
 *    (`Number`) qua `onChange` để form luôn lưu số sạch.
 *  - Đổi màu chữ/gạch chân theo `type` (`income`: xanh, `expense`: đỏ).
 *  - Có hàng nút chọn mệnh giá nhanh (20k, 50k, 100k, 200k, 500k) tiện cho mobile.
 */

// Các mệnh giá phổ biến (VNĐ) dùng làm nút điền nhanh bên dưới ô nhập tiền
const QUICK_AMOUNTS = [20000, 50000, 100000, 200000, 500000]

export default function CurrencyInput({ value, onChange, type = 'expense' }) {
  // Định dạng giá trị số thành chuỗi phân cách hàng nghìn chuẩn `vi-VN` (VD: 150000 -> "150.000")
  // Nếu `value` rỗng/0 thì để chuỗi rỗng để hiện placeholder "0"
  const formatted = value ? new Intl.NumberFormat('vi-VN').format(Number(value)) : ''

  // Xử lý mỗi khi người dùng gõ: lọc bỏ mọi ký tự không phải chữ số (dấu chấm, chữ cái, khoảng trắng...)
  const handleChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '') // Chỉ giữ lại chữ số
    // Trả về `Number` sạch cho state cha (hoặc chuỗi rỗng `''` nếu người dùng xóa hết)
    onChange(raw ? Number(raw) : '')
  }

  return (
    <div>
      {/* Ô nhập số tiền cỡ lớn kèm ký hiệu đơn vị "đ" ghim ở mép phải */}
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          value={formatted}
          onChange={handleChange}
          placeholder="0"
          className={`w-full text-3xl font-bold text-right pr-10 py-3 border-b-2 bg-transparent focus:outline-none tabular-nums ${
            type === 'income'
              ? 'text-green-600 dark:text-[#5CC9A7] border-green-500'
              : 'text-red-600 dark:text-[#F06A6A] border-red-500'
          }`}
          autoFocus
        />
        {/* Nhãn đơn vị tiền tệ cố định bên phải input */}
        <span className="absolute right-1 top-1/2 -translate-y-1/2 text-xl font-semibold text-slate-400 dark:text-[#7E968C]">
          đ
        </span>
      </div>

      {/* Hàng nút gợi ý mệnh giá nhanh (20k, 50k, 100k, 200k, 500k) */}
      <div className="flex flex-wrap gap-2 mt-3">
        {QUICK_AMOUNTS.map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => onChange(amt)}
            className="px-2.5 py-1 text-xs font-medium rounded-full bg-slate-100 dark:bg-[#1D2C27] hover:bg-teal-50 dark:hover:bg-[#1F3A31] hover:text-teal-700 dark:hover:text-[#6EE7B7] text-slate-600 dark:text-[#B4C8C0] transition"
          >
            {amt / 1000}k
          </button>
        ))}
      </div>
    </div>
  )
}