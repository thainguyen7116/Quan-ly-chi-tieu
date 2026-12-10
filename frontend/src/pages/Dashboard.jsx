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

const formatShortDate = (isoDate) => {
  if (!isoDate) return ''
  const [, m, d] = isoDate.split('-')
  return `${d}/${m}`
}

const formatCompactAxis = (val) => {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(val % 1_000_000 === 0 ? 0 : 1)}tr`
  if (val >= 1_000) return `${Math.round(val / 1_000)}k`
  return `${val}`
}

export default function Dashboard() {
  const { openAddModal, refreshKey } = useOutletContext()
  const { isDark } = useTheme()

  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const [data, setData] = useState(null)
  const [trends, setTrends] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([dashboardService.getSummary(month, year), dashboardService.getTrends(6)])
      .then(([summaryRes, trendRes]) => {
        setData(summaryRes)
        setTrends(trendRes)
      })
      .catch(() => toast.error('Không tải được dữ liệu tổng quan'))
      .finally(() => setLoading(false))
  }, [month, year, refreshKey])

  const changeMonth = (delta) => {
    let m = month + delta
    let y = year
    if (m < 1) {
      m = 12
      y -= 1
    }
    if (m > 12) {
      m = 1
      y += 1
    }
    setMonth(m)
    setYear(y)
  }

  const kpi = data?.kpi || { totalBalance: 0, totalIncome: 0, totalExpense: 0 }
  const expenseByCategory = data?.expenseByCategory || []
  const recentTransactions = data?.recentTransactions || []
  const topBudgets = data?.topBudgets || []
  const hasTrendData = trends.some((t) => t.income > 0 || t.expense > 0)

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

      {/* 3 Thẻ Tiền Tổng — mặc định ẩn, mỗi thẻ có con mắt riêng */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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

      {loading ? (
        <Skeleton rows={4} />
      ) : (
        <>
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
                          stroke={isDark ? '#141E1B' : '#FFFFFF'}
                        >
                          {expenseByCategory.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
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
                <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28]">
                  {recentTransactions.map((tx) => {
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

          {/* Biểu đồ Xu hướng Thu - Chi 6 tháng gần nhất */}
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
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#253630' : '#E4ECE8'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: isDark ? '#93ABA1' : '#5E746C' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={formatCompactAxis}
                      tick={{ fontSize: 11, fill: isDark ? '#93ABA1' : '#5E746C' }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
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
                    <Legend
                      formatter={(val) => (val === 'income' ? 'Thu nhập' : 'Chi tiêu')}
                      wrapperStyle={{ fontSize: '12px', color: isDark ? '#CBE0D8' : '#1F2E29' }}
                    />
                    <Bar dataKey="income" fill={isDark ? '#399B7E' : '#2D7A63'} radius={[6, 6, 0, 0]} maxBarSize={30} />
                    <Bar dataKey="expense" fill={isDark ? '#E05D5D' : '#D9534F'} radius={[6, 6, 0, 0]} maxBarSize={30} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Top 3 ngân sách tháng — hiển thị chi tiết trực tiếp */}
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
                  const barColor =
                    b.status === 'exceeded'
                      ? 'bg-[#C93B3B] dark:bg-[#F06A6A]'
                      : b.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-[#2D7A63] dark:bg-[#399B7E]'

                  return (
                    <div
                      key={b.id}
                      className="p-4 rounded-xl bg-[#F7FAF8] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#1F2E29] dark:text-[#E7F0EC] leading-snug break-words">
                          {b.category_name}
                        </span>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            b.status === 'exceeded'
                              ? 'text-[#C93B3B] dark:text-[#F06A6A]'
                              : b.status === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#2D7A63] dark:text-[#5CC9A7]'
                          }`}
                        >
                          {b.percentage}%
                        </span>
                      </div>

                      <div className="w-full h-2 bg-[#E1EBE6] dark:bg-[#253630] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, b.percentage)}%` }}
                        />
                      </div>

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
