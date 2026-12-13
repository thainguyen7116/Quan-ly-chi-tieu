/**
 * ============================================================================
 * AdminFeedbacksTab.jsx — Tab Quản lý Góp ý & Đánh giá 1-5 sao của người dùng
 * ============================================================================
 * Cho phép Admin:
 *  - Xem điểm sao trung bình, tổng đánh giá, số tin chưa đọc và phân bổ 1-5 sao.
 *  - Lọc theo trạng thái (Chưa xem / Đã xem) và số sao (1★–5★).
 *  - Đánh dấu đã xem từng góp ý hoặc đánh dấu xem tất cả.
 *  - Gửi phản hồi trực tiếp (hiển thị lại ngay trong FeedbackModal phía User) hoặc xóa góp ý.
 */

import { useState } from 'react'
import toast from 'react-hot-toast'
import { Check, CheckCheck, MessageSquareReply, Send, Star, Trash2 } from 'lucide-react'
import { adminService } from '../../services/adminService'
import UserAvatar from '../ui/UserAvatar'
import Skeleton from '../ui/Skeleton'

const CATEGORY_LABELS = {
  feature: 'Đề xuất tính năng',
  ui: 'Giao diện & trải nghiệm',
  bug: 'Báo lỗi',
  general: 'Góp ý chung',
}

function formatDateTime(raw) {
  if (!raw) return '—'
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return raw
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export default function AdminFeedbacksTab({
  feedbackData,
  loading,
  statusFilter,
  ratingFilter,
  onChangeStatusFilter,
  onChangeRatingFilter,
  onRefresh,
}) {
  const [replyingId, setReplyingId] = useState(null)
  const [replyText, setReplyText] = useState('')
  const [busyId, setBusyId] = useState(null)

  const feedbacks = feedbackData?.feedbacks || []
  const stats = feedbackData?.stats || {
    total: 0,
    unread: 0,
    avgRating: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  }

  const notifyAndRefresh = () => {
    window.dispatchEvent(new Event('admin-feedback-updated'))
    onRefresh?.()
  }

  const handleMarkRead = async (fb) => {
    setBusyId(fb.id)
    try {
      await adminService.updateFeedback(fb.id, { status: 'read' })
      toast.success('Đã đánh dấu đã xem')
      notifyAndRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setBusyId(null)
    }
  }

  const handleMarkAllRead = async () => {
    setBusyId('all')
    try {
      await adminService.markAllFeedbacksRead()
      toast.success('Đã đánh dấu xem tất cả góp ý')
      notifyAndRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setBusyId(null)
    }
  }

  const handleSendReply = async (fb) => {
    if (!replyText.trim()) {
      return toast.error('Vui lòng nhập nội dung phản hồi')
    }
    setBusyId(fb.id)
    try {
      await adminService.updateFeedback(fb.id, { status: 'read', admin_reply: replyText.trim() })
      toast.success('Đã gửi phản hồi cho người dùng')
      setReplyingId(null)
      setReplyText('')
      notifyAndRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gửi phản hồi thất bại')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (fb) => {
    setBusyId(fb.id)
    try {
      await adminService.deleteFeedback(fb.id)
      toast.success('Đã xóa góp ý')
      notifyAndRefresh()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa góp ý')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Thống kê sao trung bình & phân bổ 1-5 sao */}
      <div className="ledger-card p-5 rounded-2xl grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-4 text-center md:text-left md:border-r border-[#ECF2EF] dark:border-[#1E2D28] md:pr-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1]">
            Đánh giá trung bình
          </p>
          <div className="flex items-baseline justify-center md:justify-start gap-2 mt-1.5">
            <span className="text-4xl font-bold text-[#1F2E29] dark:text-[#E7F0EC] tabular-nums">
              {stats.avgRating || '0.0'}
            </span>
            <span className="text-sm font-semibold text-[#6B8279] dark:text-[#93ABA1]">/ 5.0</span>
          </div>
          <div className="flex items-center justify-center md:justify-start gap-1 mt-1.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`w-4 h-4 ${
                  s <= Math.round(stats.avgRating)
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-[#CBD8D2] dark:text-[#3A5048]'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] mt-2 tabular-nums">
            {stats.total} lượt đánh giá · <strong className="text-[#C93B3B] dark:text-[#F06A6A]">{stats.unread} chưa xem</strong>
          </p>
        </div>

        <div className="md:col-span-8 space-y-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = stats.distribution?.[star] || 0
            const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0
            return (
              <div key={star} className="flex items-center gap-2.5 text-xs tabular-nums">
                <span className="w-8 font-bold text-[#1F2E29] dark:text-[#E7F0EC] flex items-center gap-0.5">
                  {star} <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-[#E4ECE8] dark:bg-[#253630] overflow-hidden">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-10 text-right text-[#6B8279] dark:text-[#93ABA1]">{count}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Bộ lọc & nút đánh dấu xem tất cả */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => onChangeStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="unread">Chưa xem ({stats.unread})</option>
            <option value="read">Đã xem</option>
          </select>

          <select
            value={ratingFilter}
            onChange={(e) => onChangeRatingFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
          >
            <option value="">Tất cả số sao</option>
            <option value="5">5 sao</option>
            <option value="4">4 sao</option>
            <option value="3">3 sao</option>
            <option value="2">2 sao</option>
            <option value="1">1 sao</option>
          </select>
        </div>

        {stats.unread > 0 && (
          <button
            type="button"
            disabled={busyId === 'all'}
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] hover:bg-[#DCEBE5] dark:hover:bg-[#1F3D33] text-xs font-bold text-[#236350] dark:text-[#6EE7B7] transition disabled:opacity-50"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Đánh dấu xem tất cả
          </button>
        )}
      </div>

      {/* Danh sách góp ý */}
      {loading ? (
        <Skeleton rows={3} />
      ) : feedbacks.length === 0 ? (
        <div className="ledger-card rounded-2xl py-12 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
          Chưa có góp ý hay đánh giá nào phù hợp
        </div>
      ) : (
        <div className="space-y-3">
          {feedbacks.map((fb) => {
            const isUnread = fb.status === 'unread'
            const isReplying = replyingId === fb.id
            return (
              <div
                key={fb.id}
                className={`ledger-card p-4 sm:p-5 rounded-2xl space-y-3 ${
                  isUnread ? 'border-[#8FC6B2] dark:border-[#2E5E4E] bg-[#F8FCFA] dark:bg-[#162721]' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      user={{ full_name: fb.user_name, avatar: fb.user_avatar }}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                          {fb.user_name || 'Người dùng'}
                        </p>
                        {isUnread && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D93838] text-white">
                            Mới
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]">
                          {CATEGORY_LABELS[fb.category] || 'Góp ý'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] truncate">
                        {fb.user_email} · {formatDateTime(fb.created_at)}
                      </p>
                    </div>
                  </div>

                  {/* Hiển thị 1-5 sao */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= fb.rating ? 'fill-amber-400 text-amber-400' : 'text-[#CBD8D2] dark:text-[#3A5048]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-sm text-[#1F2E29] dark:text-[#E7F0EC] whitespace-pre-line leading-relaxed">
                  {fb.content}
                </p>

                {fb.admin_reply && !isReplying && (
                  <div className="p-3 rounded-xl bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#1F5B48] dark:text-[#8AE5C5]">
                    <span className="font-bold">Phản hồi của bạn: </span>
                    {fb.admin_reply}
                  </div>
                )}

                {isReplying && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Nhập phản hồi gửi lại người dùng..."
                      className="flex-1 px-3 py-2 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-xs text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === fb.id}
                        onClick={() => handleSendReply(fb)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-xs font-bold disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Gửi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingId(null)
                          setReplyText('')
                        }}
                        className="px-3 py-2 rounded-xl border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1]"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#ECF2EF] dark:border-[#1E2D28]">
                  {isUnread && (
                    <button
                      type="button"
                      disabled={busyId === fb.id}
                      onClick={() => handleMarkRead(fb)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#236350] dark:text-[#6EE7B7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] transition disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Đánh dấu đã xem
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingId(isReplying ? null : fb.id)
                      setReplyText(fb.admin_reply || '')
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#4E645C] dark:text-[#B4C8C0] hover:bg-[#F4F8F6] dark:hover:bg-[#1B2823] transition"
                  >
                    <MessageSquareReply className="w-3.5 h-3.5" />
                    {fb.admin_reply ? 'Sửa phản hồi' : 'Phản hồi'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === fb.id}
                    onClick={() => handleDelete(fb)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
