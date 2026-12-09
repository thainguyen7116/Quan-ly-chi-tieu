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
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ArrowLeftRight,
  Eye,
  EyeOff,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { authService } from '../services/authService'
import { dashboardService } from '../services/dashboardService'
import { formatVND } from '../utils/format'
import { CategoryIcon } from '../utils/categoryIcons'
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
  const { user, updateUser } = useAuth()
  const { openAddModal, refreshKey } = useOutletContext()

  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const [data, setData] = useState(null)
  const [trends, setTrends] = useState([])
  const [loading, setLoading] = useState(true)

  const hideBalance = Boolean(user?.hide_balance)
  const displayMoney = (amount, prefix = '') =>
    hideBalance ? '•••••• đ' : `${prefix}${formatVND(amount)}`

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
    if (m < 1) { m = 12; y -= 1 }
    if (m > 12) { m = 1; y += 1 }
    setMonth(m)
    setYear(y)
  }

  const handleTogglePrivacy = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    const nextValue = !hideBalance
    updateUser({ hide_balance: nextValue })
    try {
      await authService.updatePreferences({ hide_balance: nextValue })
    } catch {
      updateUser({ hide_balance: !nextValue })
      toast.error('Không cập nhật được chế độ ẩn số dư')
    }
  }

  const kpi = data?.kpi || { totalBalance: 0, totalIncome: 0, totalExpense: 0 }
  const netCashflow = kpi.totalIncome - kpi.totalExpense
  const expenseByCategory = data?.expenseByCategory || []
  const recentTransactions = data?.recentTransactions || []
  const topBudgets = data?.topBudgets || []
  const hasTrendData = trends.some((t) => t.income > 0 || t.expense > 0)

  return (
    <div className="space-y-6">
      {/* Header + Chọn tháng */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Xin chào, {user?.full_name}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tổng quan thu chi tháng {month}/{year}
            {!hideBalance && (kpi.totalIncome > 0 || kpi.totalExpense > 0) && (
              <>
                {' • Chênh lệch: '}
                <strong className={netCashflow >= 0 ? 'text-teal-700' : 'text-red-600'}>
                  {netCashflow >= 0 ? '+' : ''}
                  {formatVND(netCashflow)}
                </strong>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePrivacy}
            title={hideBalance ? 'Hiện số dư' : 'Ẩn số dư'}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-teal-600 hover:bg-slate-50 transition"
          >
            {hideBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
            <button onClick={() => changeMonth(-1)} className="p-1 hover:bg-slate-100 rounded-lg">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <span className="text-sm font-semibold text-slate-700 min-w-[100px] text-center">
              Tháng {month}/{year}
            </span>
            <button onClick={() => changeMonth(1)} className="p-1 hover:bg-slate-100 rounded-lg">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
      </div>

      {/* 3 Thẻ KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          to="/wallets"
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-teal-300 transition block"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Tổng số dư hiện tại</span>
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-3 tabular-nums">
            {displayMoney(kpi.totalBalance)}
          </p>
          <p className="text-[11px] text-teal-600 font-medium mt-1">Xem & quản lý ví →</p>
        </Link>

        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Thu tháng {month}</span>
            <div className="w-9 h-9 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-bold text-green-600 mt-3 tabular-nums">
            {displayMoney(kpi.totalIncome, '+')}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Chi tháng {month}</span>
            <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <TrendingDown className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-bold text-red-600 mt-3 tabular-nums">
            {displayMoney(kpi.totalExpense, '-')}
          </p>
        </div>
      </div>

      {loading ? (
        <Skeleton rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Biểu đồ tròn phân bổ chi tiêu */}
            <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200">
              <h3 className="text-base font-semibold text-slate-800 mb-4">
                Cơ cấu chi tiêu tháng {month}/{year}
              </h3>

              {expenseByCategory.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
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
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          {expenseByCategory.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => (hideBalance ? '•••••• đ' : formatVND(val))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {expenseByCategory.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-slate-700 truncate">{item.name}</span>
                          <span className="text-slate-400">({item.percentage}%)</span>
                        </div>
                        <span className="font-semibold text-slate-800 tabular-nums shrink-0 ml-2">
                          {displayMoney(item.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 5 Giao dịch gần nhất */}
            <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-800">Giao dịch gần đây</h3>
                <Link
                  to="/transactions"
                  className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
                >
                  Xem tất cả
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentTransactions.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <p className="text-sm text-slate-400 mb-3">Chưa có giao dịch trong tháng này</p>
                  <button
                    onClick={openAddModal}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                  >
                    + Ghi giao dịch đầu tiên
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentTransactions.map((tx) => {
                    const isTransfer = tx.type === 'transfer'
                    return (
                      <div key={tx.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: isTransfer ? '#2563EB' : tx.category_color || '#64748B' }}
                        >
                          {isTransfer ? (
                            <ArrowLeftRight className="w-4 h-4" />
                          ) : (
                            <CategoryIcon name={tx.category_icon} className="w-4 h-4" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">
                            {isTransfer ? 'Chuyển ví' : tx.category_name || 'Chưa phân loại'}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {formatShortDate(tx.transaction_date)} • {tx.wallet_name}
                          </p>
                        </div>

                        <span
                          className={`text-sm font-bold tabular-nums shrink-0 ${
                            isTransfer
                              ? 'text-blue-600'
                              : tx.type === 'income'
                              ? 'text-green-600'
                              : 'text-red-600'
                          }`}
                        >
                          {displayMoney(tx.amount, isTransfer ? '' : tx.type === 'income' ? '+' : '-')}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Biểu đồ Xu hướng Thu - Chi 6 tháng gần nhất */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-800">
                  Xu hướng Thu – Chi 6 tháng gần nhất
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  So sánh tổng thu nhập và chi tiêu qua từng tháng
                </p>
              </div>
            </div>

            {!hasTrendData ? (
              <div className="py-10 text-center text-sm text-slate-400">
                Chưa có đủ dữ liệu thu chi trong 6 tháng gần đây để vẽ biểu đồ xu hướng
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trends} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => (hideBalance ? '••' : formatCompactAxis(v))}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        hideBalance ? '•••••• đ' : formatVND(val),
                        name === 'income' ? 'Thu nhập' : 'Chi tiêu',
                      ]}
                      contentStyle={{ borderRadius: '12px', borderColor: '#E2E8F0', fontSize: '12px' }}
                    />
                    <Legend
                      formatter={(val) => (val === 'income' ? 'Thu nhập' : 'Chi tiêu')}
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                    <Bar dataKey="income" fill="#16A34A" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="expense" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Top 3 ngân sách tháng */}
          {topBudgets.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-800">
                  Theo dõi ngân sách tháng {month}/{year}
                </h3>
                <Link
                  to="/budgets"
                  className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
                >
                  Chi tiết
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {topBudgets.map((b) => {
                  const barColor =
                    b.status === 'exceeded'
                      ? 'bg-red-600'
                      : b.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-green-500'

                  return (
                    <div key={b.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate">{b.category_name}</span>
                        <span
                          className={`font-bold tabular-nums ${
                            b.status === 'exceeded'
                              ? 'text-red-600'
                              : b.status === 'warning'
                              ? 'text-amber-600'
                              : 'text-green-600'
                          }`}
                        >
                          {b.percentage}%
                        </span>
                      </div>

                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, b.percentage)}%` }}
                        />
                      </div>

                      <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>{displayMoney(b.spent)}</span>
                        <span>/ {displayMoney(b.amount_limit)}</span>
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