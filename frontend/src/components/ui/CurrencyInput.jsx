const QUICK_AMOUNTS = [20000, 50000, 100000, 200000, 500000]

export default function CurrencyInput({ value, onChange, type = 'expense' }) {
  const formatted = value ? new Intl.NumberFormat('vi-VN').format(Number(value)) : ''

  const handleChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '') // Chỉ giữ lại chữ số
    onChange(raw ? Number(raw) : '')
  }

  return (
    <div>
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          value={formatted}
          onChange={handleChange}
          placeholder="0"
          className={`w-full text-3xl font-bold text-right pr-10 py-3 border-b-2 bg-transparent focus:outline-none tabular-nums ${
            type === 'income'
              ? 'text-green-600 border-green-500'
              : 'text-red-600 border-red-500'
          }`}
          autoFocus
        />
        <span className="absolute right-1 top-1/2 -translate-y-1/2 text-xl font-semibold text-slate-400">
          đ
        </span>
      </div>

      {/* Gợi ý mệnh giá nhanh */}
      <div className="flex flex-wrap gap-2 mt-3">
        {QUICK_AMOUNTS.map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => onChange(amt)}
            className="px-2.5 py-1 text-xs font-medium rounded-full bg-slate-100 hover:bg-teal-50 hover:text-teal-700 text-slate-600 transition"
          >
            {amt / 1000}k
          </button>
        ))}
      </div>
    </div>
  )
}