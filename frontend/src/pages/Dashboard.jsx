/**
 * ============================================================================
 * Dashboard.jsx — Trang Tổng quan tài chính (Route `/`)
 * ============================================================================
 * Luồng dữ liệu:
 *  - Nhận `{ openAddModal, refreshKey }` từ `AppLayout` qua `useOutletContext()`.
 *  - Khi đổi tháng/năm hoặc `refreshKey` tăng (vừa thêm/sửa/xóa giao dịch),
 *    gọi song song `dashboardService.getSummary(month, year)` và `getTrends(6)`.
 *  - Gồm 4 khối chính:
 *    1) 3 thẻ KPI lớn (Tổng số dư, Tổng thu, Tổng chi) dùng `RevealableMoney`
 *       có con mắt ẩn/hiện riêng để bảo mật khi mở máy nơi công cộng.
 *    2) Biểu đồ tròn (PieChart) cơ cấu chi tiêu + danh sách 5 giao dịch gần nhất.
 *    3) Biểu đồ cột (BarChart) so sánh Thu - Chi 6 tháng gần nhất.
 *    4) Top 3 ngân sách đang dùng nhiều nhất trong tháng.
 */

import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts'
import { dashboardService } from '../services/dashboardService'
import { useTheme } from '../context/ThemeContext'
import { formatVND } from '../utils/format'
import { CategoryBadge, CategoryIcon } from '../utils/categoryIcons'
import RevealableMoney from '../components/ui/RevealableMoney'
import Skeleton from '../components/ui/Skeleton'

// ============================================================================
// HÀM TIỆN ÍCH ĐỊNH DẠNG NGÀY & TRỤC BIỂU ĐỒ
// ============================================================================

// Chuyển ngày định dạng ISO (YYYY-MM-DD) thành chuỗi ngắn gọn "DD/MM" để hiển thị trên danh sách gần đây
const formatShortDate = (isoDate) => {
  if (!isoDate) return ''
  // Tách chuỗi theo dấu '-' và bỏ qua phần năm, chỉ lấy tháng (m) và ngày (d)
  const [, m, d] = isoDate.split('-')
  return `${d}/${m}`
}

// Rút gọn nhãn số tiền trên trục Y của biểu đồ cột (VD: 1.500.000 -> "1.5tr", 500.000 -> "500k")
const formatCompactAxis = (val) => {
  // Nếu từ 1 triệu trở lên: chia cho 1 triệu, chỉ giữ 1 chữ số thập phân khi không chia hết
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}tr`
  // Nếu từ 1 nghìn trở lên: làm tròn về đơn vị nghìn ("k")
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`
  // Giá trị nhỏ hơn 1 nghìn giữ nguyên dạng chuỗi
  return `${val}`
}

export default function Dashboard() {
  // ==========================================================================
  // CONTEXT, THEME & STATE QUẢN LÝ DỮ LIỆU
  // ==========================================================================

  // Lấy hàm mở modal thêm nhanh giao dịch và khóa đồng bộ dữ liệu từ AppLayout
  const { openAddModal, refreshKey } = useOutletContext()
  // Lấy trạng thái giao diện sáng/tối để chỉnh màu viền, trục và tooltip cho biểu đồ Recharts
  const { isDark } = useTheme()

  // Khởi tạo tháng/năm mặc định theo thời điểm hiện tại của hệ thống
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  // Lưu dữ liệu tổng quan theo tháng (KPI, cơ cấu chi, giao dịch gần đây, top ngân sách)
  const [data, setData] = useState(null)
  // Lưu chuỗi dữ liệu xu hướng Thu - Chi 6 tháng gần nhất cho biểu đồ cột
  const [trends, setTrends] = useState([])
  // Trạng thái đang tải dữ liệu để hiển thị khung Skeleton
  const [loading, setLoading] = useState(true)

  // ==========================================================================
  // EFFECT TẢI DỮ LIỆU TỔNG QUAN & XU HƯỚNG
  // ==========================================================================

  // Tự động tải lại tổng quan + xu hướng 6 tháng khi đổi tháng hoặc có biến động giao dịch (refreshKey)
  useEffect(() => {
    setLoading(true)
    // Gọi song song 2 API để rút ngắn thời gian chờ và đồng bộ trạng thái hiển thị
    Promise.all([dashboardService.getSummary(month, year), dashboardService.getTrends(6)])
      .then(([summaryRes, trendRes]) => {
        // Cập nhật kết quả tổng quan tháng và mảng xu hướng 6 tháng
        setData(summaryRes)
        setTrends(trendRes)
      })
      .catch(() => toast.error('Không tải được dữ liệu tổng quan'))
      .finally(() => setLoading(false))
  }, [month, year, refreshKey])

  // ==========================================================================
  // HÀM XỬ LÝ SỰ KIỆN
  // ==========================================================================

  // Điều hướng lùi/tiến tháng (delta = -1 hoặc +1) và tự động cuộn năm khi vượt mốc 1..12
  const changeMonth = (delta) => {
    let m = month + delta
    let y = year
    // Lùi từ tháng 1 -> chuyển sang tháng 12 của năm trước
    if (m < 1) {
      m = 12
      y -= 1
    }
    // Tiến từ tháng 12 -> chuyển sang tháng 1 của năm sau
    if (m > 12) {
      m = 1
      y += 1
    }
    setMonth(m)
    setYear(y)
  }

  // ==========================================================================
  // DỮ LIỆU TÍNH TOÁN (FALLBACK AN TOÀN KHI CHƯA CÓ DỮ LIỆU)
  // ==========================================================================

  // Trích xuất các khối dữ liệu từ response kèm giá trị mặc định để tránh lỗi undefined khi render
  const kpi = data?.kpi || { totalBalance: 0, totalIncome: 0, totalExpense: 0 }
  const expenseByCategory = data?.expenseByCategory || []
  const recentTransactions = data?.recentTransactions || []
  const topBudgets = data?.topBudgets || []
  // Kiểm tra có ít nhất 1 tháng phát sinh thu hoặc chi để quyết định vẽ biểu đồ cột hay hiện thông báo trống
  const hasTrendData = trends.some((t) => t.income > 0 || t.expense > 0)

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <div className="space-y-6">
      {/* Header gọn gàng + Bộ chọn tháng (không dùng banner lớn gây chói) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Tổng quan</h2>

        <div className="flex items-center gap-1.5 bg-white dark:bg-[#141E1B] px-2.5 py-1.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630]">
          <button
            onClick={() => changeMonth(-1)}
            className="px-2 py-0.5 hover:bg-[#EAF3F0] dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
            aria-label="Tháng trước"
          >
            ‹
          </button>
          <span className="text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC] min-w-[104px] text-center">
            Tháng {month}/{year}
          </span>
          <button
            onClick={() => changeMonth(1)}
            className="px-2 py-0.5 hover:bg-[#EAF3F0] dark:hover:bg-[#1E312A] rounded-lg text-sm font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
            aria-label="Tháng sau"
          >
            ›
          </button>
        </div>
      </div>

      {/* Khối 1: 3 Thẻ Tiền Tổng — mặc định ẩn, mỗi thẻ có con mắt riêng */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Thẻ KPI 1: Tổng số dư tất cả các ví (bấm vào đi tới trang Quản lý ví) */}
        <Link
          to="/wallets"
          className="ledger-card p-5 rounded-2xl hover:border-[#9DC6B7] dark:hover:border-[#396354] transition block"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#5E746C] dark:text-[#93ABA1] uppercase tracking-wider">
              Tổng số dư hiện tại
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] text-[#2D7A63] dark:text-[#5CC9A7] flex items-center justify-center">
              <CategoryIcon name="wallet" className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <RevealableMoney
              amount={kpi.totalBalance}
              className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]"
              iconSize="w-[18px] h-[18px]"
            />
          </div>
          <p className="text-xs text-[#2D7A63] dark:text-[#5CC9A7] font-semibold mt-1.5">Quản lý ví →</p>
        </Link>

        {/* Thẻ KPI 2: Tổng thu nhập trong tháng đang chọn */}
        <div className="ledger-card p-5 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#5E746C] dark:text-[#93ABA1] uppercase tracking-wider">
              Tổng thu tháng {month}
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] text-[#2D7A63] dark:text-[#5CC9A7] flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="w-5 h-5">
                <path d="M5 16l6-6 4 4 5-6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M15 8h5v5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
          <div className="mt-3">
            <RevealableMoney
              amount={kpi.totalIncome}
              prefix="+"
              className="text-2xl font-bold text-[#2D7A63] dark:text-[#5CC9A7]"
              iconSize="w-[18px] h-[18px]"
            />
          </div>
        </div>

        {/* Thẻ KPI 3: Tổng chi tiêu trong tháng đang chọn */}
        <div className="ledger-card p-5 rounded-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#5E746C] dark:text-[#93ABA1] uppercase tracking-wider">
              Tổng chi tháng {month}
            </span>
            <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A] flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="w-5 h-5">
                <path d="M5 8l6 6 4-4 5 6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M15 16h5v-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
          <div className="mt-3">
            <RevealableMoney
              amount={kpi.totalExpense}
              prefix="-"
              className="text-2xl font-bold text-[#C93B3B] dark:text-[#F06A6A]"
              iconSize="w-[18px] h-[18px]"
            />
          </div>
        </div>
      </div>

      {/* Nội dung biểu đồ & danh sách: hiện Skeleton khi đang tải */}
      {loading && !data ? (
        <Skeleton rows={4} />
      ) : (
        <>
          {/* Khối 2: Hàng 12 cột gồm Biểu đồ cơ cấu chi tiêu (7 cột) + Giao dịch gần đây (5 cột) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Biểu đồ tròn phân bổ chi tiêu — hiển thị chi tiết trực tiếp */}
            <div className="lg:col-span-7 ledger-card p-5 rounded-2xl">
              <h3 className="text-lg font-bold text-[#1F2E29] dark:text-[#E7F0EC] mb-4 pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
                Cơ cấu chi tiêu tháng {month}/{year}
              </h3>

              {expenseByCategory.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
                  Chưa có khoản chi nào trong tháng {month}/{year}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
                  {/* Vòng biểu đồ Donut (Recharts PieChart) */}
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={expenseByCategory}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={84}
                          paddingAngle={3}
                          animationDuration={280}
                          stroke={isDark ? '#141E1B' : '#FFFFFF'}
                        >
                          {/* Gán màu sắc tương ứng cho từng lát cắt danh mục */}
                          {expenseByCategory.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        {/* Tooltip hiển thị số tiền định dạng VND theo theme sáng/tối */}
                        <Tooltip
                          formatter={(val) => formatVND(val)}
                          contentStyle={{
                            borderRadius: '12px',
                            borderColor: isDark ? '#253630' : '#DCE7E2',
                            backgroundColor: isDark ? '#141E1B' : '#FFFFFF',
                            color: isDark ? '#E7F0EC' : '#1F2E29',
                            fontSize: '13px',
                          }}
                          itemStyle={{ color: isDark ? '#E7F0EC' : '#1F2E29' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Danh sách chú thích chi tiết từng danh mục kèm % và tổng tiền */}
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {expenseByCategory.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] break-words">
                            {item.name}
                          </span>
                          <span className="text-[#6B8279] dark:text-[#93ABA1] shrink-0">({item.percentage}%)</span>
                        </div>
                        <span className="font-bold text-[#1F2E29] dark:text-[#E7F0EC] tabular-nums shrink-0 ml-2">
                          {formatVND(item.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 5 Giao dịch gần nhất — hiển thị số tiền chi tiết trực tiếp */}
            <div className="lg:col-span-5 ledger-card p-5 rounded-2xl flex flex-col">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
                <h3 className="text-lg font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Giao dịch gần đây</h3>
                <Link to="/transactions" className="text-xs font-bold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
                  Xem tất cả →
                </Link>
              </div>

              {recentTransactions.length === 0 ? (
                /* Trạng thái rỗng: gợi ý mở modal thêm giao dịch ngay */
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <p className="text-sm text-[#6B8279] dark:text-[#93ABA1] mb-3">Chưa có giao dịch trong tháng này</p>
                  <button
                    onClick={openAddModal}
                    className="px-4 py-2 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-xs font-bold"
                  >
                    + Ghi giao dịch đầu tiên
                  </button>
                </div>
              ) : (
                /* Danh sách tối đa 5 giao dịch mới nhất trong tháng */
                <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28]">
                  {recentTransactions.map((tx) => {
                    // Phân biệt giao dịch chuyển ví nội bộ với thu/chi thông thường
                    const isTransfer = tx.type === 'transfer'
                    return (
                      <div key={tx.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                        <CategoryBadge
                          icon={tx.category_icon}
                          color={tx.category_color}
                          size="md"
                          isTransfer={isTransfer}
                        />

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] leading-snug break-words">
                            {isTransfer ? 'Chuyển ví' : tx.category_name || 'Chưa phân loại'}
                          </p>
                          <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] truncate">
                            {formatShortDate(tx.transaction_date)} • {tx.wallet_name}
                          </p>
                        </div>

                        {/* Số tiền tô màu theo loại: xanh dương (chuyển ví), xanh lá (thu), đỏ (chi) */}
                        <span
                          className={`text-sm font-bold tabular-nums shrink-0 ${
                            isTransfer
                              ? 'text-blue-600 dark:text-blue-400'
                              : tx.type === 'income'
                              ? 'text-[#2D7A63] dark:text-[#5CC9A7]'
                              : 'text-[#C93B3B] dark:text-[#F06A6A]'
                          }`}
                        >
                          {isTransfer ? '' : tx.type === 'income' ? '+' : '-'}
                          {formatVND(tx.amount)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Khối 3: Biểu đồ cột Xu hướng Thu - Chi 6 tháng gần nhất */}
          <div className="ledger-card p-5 rounded-2xl">
            <div className="mb-4 pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
              <h3 className="text-lg font-bold text-[#1F2E29] dark:text-[#E7F0EC]">
                Xu hướng Thu – Chi 6 tháng gần nhất
              </h3>
              <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-0.5">
                So sánh tổng thu nhập và chi tiêu qua từng tháng
              </p>
            </div>

            {!hasTrendData ? (
              <div className="py-10 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
                Chưa có đủ dữ liệu thu chi trong 6 tháng gần đây
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trends} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    {/* Đường lưới ngang nét đứt */}
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#253630' : '#E4ECE8'}
                      vertical={false}
                    />
                    {/* Trục hoành hiển thị tên từng tháng */}
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: isDark ? '#93ABA1' : '#5E746C' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    {/* Trục tung rút gọn đơn vị nghìn/triệu qua formatCompactAxis */}
                    <YAxis
                      tickFormatter={formatCompactAxis}
                      tick={{ fontSize: 11, fill: isDark ? '#93ABA1' : '#5E746C' }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
                    {/* Tooltip hiển thị chi tiết Thu nhập / Chi tiêu bằng VND khi di chuột */}
                    <Tooltip
                      formatter={(val, name) => [
                        formatVND(val),
                        name === 'income' ? 'Thu nhập' : 'Chi tiêu',
                      ]}
                      contentStyle={{
                        borderRadius: '12px',
                        borderColor: isDark ? '#253630' : '#DCE7E2',
                        backgroundColor: isDark ? '#141E1B' : '#FFFFFF',
                        color: isDark ? '#E7F0EC' : '#1F2E29',
                        fontSize: '13px',
                      }}
                      cursor={{ fill: isDark ? 'rgba(92, 201, 167, 0.08)' : 'rgba(45, 122, 99, 0.06)' }}
                    />
                    {/* Chú giải 2 nhóm cột Thu nhập và Chi tiêu */}
                    <Legend
                      formatter={(val) => (val === 'income' ? 'Thu nhập' : 'Chi tiêu')}
                      wrapperStyle={{ fontSize: '12px', color: isDark ? '#CBE0D8' : '#1F2E29' }}
                    />
                    {/* Cột Thu nhập (xanh ngọc) và Cột Chi tiêu (đỏ) bo tròn đỉnh trên */}
                    <Bar dataKey="income" fill={isDark ? '#399B7E' : '#2D7A63'} radius={[6, 6, 0, 0]} maxBarSize={30} animationDuration={280} />
                    <Bar dataKey="expense" fill={isDark ? '#E05D5D' : '#D9534F'} radius={[6, 6, 0, 0]} maxBarSize={30} animationDuration={280} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Khối 4: Top 3 ngân sách đang dùng nhiều nhất trong tháng — chỉ hiện khi có ngân sách */}
          {topBudgets.length > 0 && (
            <div className="ledger-card p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
                <h3 className="text-lg font-bold text-[#1F2E29] dark:text-[#E7F0EC]">
                  Theo dõi ngân sách tháng {month}/{year}
                </h3>
                <Link to="/budgets" className="text-xs font-bold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline">
                  Chi tiết →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {topBudgets.map((b) => {
                  // Xác định mức cảnh báo (đỏ: vượt hạn mức/vượt thu, vàng: cảnh báo/vượt kế hoạch, xanh: an toàn)
                  const isRed = b.status === 'exceeded' || b.status === 'over_income'
                  const isAmber =
                    b.status === 'warning' || b.status === 'over_balance' || b.status === 'plan_warning'
                  // Chọn màu thanh tiến độ tương ứng với mức cảnh báo
                  const barColor = isRed
                    ? 'bg-[#C93B3B] dark:bg-[#F06A6A]'
                    : isAmber
                    ? 'bg-amber-500'
                    : 'bg-[#2D7A63] dark:bg-[#399B7E]'

                  return (
                    <div
                      key={b.id}
                      className="p-4 rounded-xl bg-[#F7FAF8] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] space-y-2.5"
                    >
                      {/* Tên danh mục & nhãn trạng thái / % sử dụng */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#1F2E29] dark:text-[#E7F0EC] leading-snug break-words">
                          {b.category_name}
                        </span>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            isRed
                              ? 'text-[#C93B3B] dark:text-[#F06A6A]'
                              : isAmber
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#2D7A63] dark:text-[#5CC9A7]'
                          }`}
                        >
                          {b.status === 'over_income'
                            ? 'Vượt thu'
                            : b.status === 'over_balance' || b.status === 'plan_warning'
                            ? 'Vượt kế hoạch thu'
                            : `${b.percentage}%`}
                        </span>
                      </div>

                      {/* Thanh tiến độ chi tiêu (giới hạn chiều rộng tối đa 100%) */}
                      <div className="w-full h-2 bg-[#E1EBE6] dark:bg-[#253630] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, b.percentage)}%` }}
                        />
                      </div>

                      {/* Số tiền đã chi / hạn mức đặt ra */}
                      <div className="flex justify-between text-xs text-[#5E746C] dark:text-[#93ABA1] tabular-nums">
                        <span>{formatVND(b.spent)}</span>
                        <span>/ {formatVND(b.amount_limit)}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
