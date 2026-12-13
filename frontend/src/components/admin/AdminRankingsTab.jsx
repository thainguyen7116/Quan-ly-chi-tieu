/**
 * ============================================================================
 * AdminRankingsTab.jsx — Tab Bảng xếp hạng (Rank) User hoạt động nhiều nhất
 * ============================================================================
 * Hiển thị Top 3 nổi bật và bảng xếp hạng đầy đủ theo điểm hoạt động:
 *  - Tính từ số giao dịch, số ngày ghi chép, ngân sách và số ví.
 *  - Phân hạng Rank: Kim Cương / Vàng / Bạc / Đồng / Tân thủ.
 *  - Bấm vào tên bất kỳ user nào để mở Modal chi tiết tài khoản.
 */

import { Award, Crown, Flame, Medal, Trophy } from 'lucide-react'
import UserAvatar from '../ui/UserAvatar'
import Skeleton from '../ui/Skeleton'

const TIER_STYLE = {
  diamond: {
    label: 'Kim Cương',
    cls: 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/60',
  },
  gold: {
    label: 'Vàng',
    cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  },
  silver: {
    label: 'Bạc',
    cls: 'bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700',
  },
  bronze: {
    label: 'Đồng',
    cls: 'bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60',
  },
  starter: {
    label: 'Tân thủ',
    cls: 'bg-[#F4F8F6] dark:bg-[#1A2723] text-[#5E746C] dark:text-[#93ABA1] border-[#DCE7E2] dark:border-[#253630]',
  },
}

function RankBadge({ rank }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-300 font-bold text-xs">
        <Crown className="w-4 h-4" />
      </span>
    )
  }
  if (rank === 2) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-200 font-bold text-xs">
        <Medal className="w-4 h-4" />
      </span>
    )
  }
  if (rank === 3) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-600 dark:text-orange-300 font-bold text-xs">
        <Award className="w-4 h-4" />
      </span>
    )
  }
  return (
    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#F4F8F6] dark:bg-[#192622] text-[#5E746C] dark:text-[#93ABA1] font-bold text-xs tabular-nums">
      #{rank}
    </span>
  )
}

export default function AdminRankingsTab({ rankings, loading, onOpenUser }) {
  if (loading) {
    return <Skeleton rows={4} />
  }

  if (!rankings || rankings.length === 0) {
    return (
      <div className="ledger-card rounded-2xl py-12 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
        Chưa có dữ liệu xếp hạng người dùng
      </div>
    )
  }

  const top3 = rankings.slice(0, 3)
  const maxScore = Math.max(1, rankings[0]?.activity_score || 1)

  return (
    <div className="space-y-5">
      {/* Bục Top 3 người dùng tích cực nhất */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {top3.map((u) => {
          const tier = TIER_STYLE[u.rank_tier] || TIER_STYLE.starter
          const isFirst = u.rank === 1
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => onOpenUser?.(u.id)}
              className={`text-left ledger-card p-5 rounded-2xl transition hover:border-[#9DC6B7] dark:hover:border-[#396354] ${
                isFirst ? 'ring-1 ring-[#2D7A63]/35 dark:ring-[#5CC9A7]/35' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <RankBadge rank={u.rank} />
                  <span className="text-xs font-bold text-[#5E746C] dark:text-[#93ABA1]">Top {u.rank}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${tier.cls}`}>
                  {tier.label}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <UserAvatar user={u} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">{u.full_name}</p>
                  <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] truncate">{u.email}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#ECF2EF] dark:border-[#1E2D28] grid grid-cols-3 gap-2 text-center tabular-nums">
                <div>
                  <p className="text-base font-bold text-[#2D7A63] dark:text-[#5CC9A7]">{u.activity_score}</p>
                  <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1]">Điểm</p>
                </div>
                <div>
                  <p className="text-base font-bold text-[#1F2E29] dark:text-[#E7F0EC]">{u.transaction_count}</p>
                  <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1]">Giao dịch</p>
                </div>
                <div>
                  <p className="text-base font-bold text-[#1F2E29] dark:text-[#E7F0EC]">{u.active_days}</p>
                  <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1]">Ngày ghi</p>
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {/* Bảng xếp hạng đầy đủ toàn bộ tài khoản */}
      <div className="ledger-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#ECF2EF] dark:border-[#1E2D28] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7]" />
            <h3 className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC]">
              Bảng xếp hạng mức độ sử dụng ({rankings.length} tài khoản)
            </h3>
          </div>
          <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1]">
            Điểm = Giao dịch×10 + Ngày hoạt động×15 + Ngân sách×12 + Ví×5
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F6F8F7] dark:bg-[#192622] border-b border-[#E4ECE8] dark:border-[#253630] text-[11px] font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1]">
                <th className="px-4 py-3">Hạng</th>
                <th className="px-4 py-3">Người dùng</th>
                <th className="px-4 py-3">Cấp bậc (Rank)</th>
                <th className="px-4 py-3">Hoạt động</th>
                <th className="px-4 py-3 hidden md:table-cell">30 ngày qua</th>
                <th className="px-4 py-3 text-right">Điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28] text-sm">
              {rankings.map((u) => {
                const tier = TIER_STYLE[u.rank_tier] || TIER_STYLE.starter
                const pct = Math.min(100, Math.round((u.activity_score / maxScore) * 100))
                return (
                  <tr
                    key={u.id}
                    onClick={() => onOpenUser?.(u.id)}
                    className="hover:bg-[#F8FAF9] dark:hover:bg-[#192622] transition cursor-pointer"
                  >
                    <td className="px-4 py-3 whitespace-nowrap">
                      <RankBadge rank={u.rank} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar user={u} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] truncate max-w-[180px]">
                            {u.full_name}
                          </p>
                          <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] truncate max-w-[200px]">
                            {u.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${tier.cls}`}>
                        {tier.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-[#4E645C] dark:text-[#B4C8C0] tabular-nums">
                      <strong>{u.transaction_count}</strong> GD · <strong>{u.active_days}</strong> ngày · {u.budget_count} ngân sách
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell whitespace-nowrap text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#2D7A63] dark:text-[#5CC9A7]">
                        <Flame className="w-3.5 h-3.5" />
                        {u.tx_30d_count} GD
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex flex-col items-end gap-1 min-w-[78px]">
                        <span className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] tabular-nums">
                          {u.activity_score} đ
                        </span>
                        <div className="w-20 h-1.5 rounded-full bg-[#E4ECE8] dark:bg-[#253630] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#2D7A63] dark:bg-[#5CC9A7]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
