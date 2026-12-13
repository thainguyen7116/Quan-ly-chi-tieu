/**
 * ============================================================================
 * NotificationBell.jsx — Chuông thông báo cập nhật & tính năng mới từ chủ dự án
 * ============================================================================
 * Luồng hoạt động:
 *  - Tải danh sách thông báo + số chưa đọc (`unreadCount`) khi người dùng đăng nhập,
 *    khi cửa sổ được focus lại, hoặc khi nhận sự kiện `announcements-updated`.
 *  - Nếu `unreadCount > 0` -> hiển thị badge đỏ có số (tối đa `9+`) ngay trên chuông.
 *  - Bấm vào chuông -> mở Modal danh sách bản cập nhật/tính năng mới từ chủ dự án;
 *    bấm vào tin chưa đọc sẽ tự đánh dấu đã đọc và giảm số trên chuông ngay lập tức.
 */

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Bell, CheckCheck, Megaphone, Sparkles, Star, Wrench } from 'lucide-react'
import { announcementService } from '../services/announcementService'
import Modal from './ui/Modal'
import Skeleton from './ui/Skeleton'

const TYPE_META = {
  feature: {
    label: 'Tính năng mới',
    icon: Sparkles,
    cls: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]',
  },
  update: {
    label: 'Cập nhật',
    icon: Wrench,
    cls: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300',
  },
  notice: {
    label: 'Lưu ý',
    icon: Megaphone,
    cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
  },
}

function formatDateTime(raw) {
  if (!raw) return ''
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

export default function NotificationBell({ onOpenFeedback, className = '' }) {
  const [isOpen, setIsOpen] = useState(false)
  const [announcements, setAnnouncements] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)

  const loadAnnouncements = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true)
    try {
      const data = await announcementService.getAll()
      setAnnouncements(data.announcements || [])
      setUnreadCount(Number(data.unreadCount || 0))
    } catch {
      // Giữ im lặng khi tải nền để không làm phiền trải nghiệm người dùng
    } finally {
      if (showLoader) setLoading(false)
    }
  }, [])

  // Tải số thông báo chưa đọc ngay khi vào ứng dụng, khi quay lại tab hoặc khi có sự kiện cập nhật
  useEffect(() => {
    loadAnnouncements(false)
    const onRefresh = () => loadAnnouncements(false)
    const onFocus = () => loadAnnouncements(false)
    window.addEventListener('announcements-updated', onRefresh)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('announcements-updated', onRefresh)
      window.removeEventListener('focus', onFocus)
    }
  }, [loadAnnouncements])

  const handleOpen = () => {
    setIsOpen(true)
    loadAnnouncements(announcements.length === 0)
  }

  const handleReadItem = async (item) => {
    if (item.is_read) return
    // Cập nhật giao diện lạc quan trước để số trên chuông giảm ngay lập tức
    setAnnouncements((prev) => prev.map((a) => (a.id === item.id ? { ...a, is_read: true } : a)))
    setUnreadCount((c) => Math.max(0, c - 1))
    try {
      await announcementService.markRead(item.id)
      window.dispatchEvent(new Event('announcements-updated'))
    } catch {
      loadAnnouncements(false)
    }
  }

  const handleReadAll = async () => {
    if (unreadCount === 0 || markingAll) return
    setMarkingAll(true)
    try {
      await announcementService.markAllRead()
      setAnnouncements((prev) => prev.map((a) => ({ ...a, is_read: true })))
      setUnreadCount(0)
      window.dispatchEvent(new Event('announcements-updated'))
      toast.success('Đã đánh dấu đọc tất cả thông báo')
    } catch {
      toast.error('Không thể cập nhật trạng thái đọc')
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        title="Thông báo cập nhật"
        aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} tin chưa đọc)` : 'Thông báo'}
        className={`relative p-2 rounded-xl text-[#4E645C] dark:text-[#9BB2A8] hover:text-[#236350] dark:hover:text-[#6EE7B7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] transition shrink-0 ${className}`}
      >
        <Bell className="w-[18px] h-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D93838] text-white text-[10px] font-bold flex items-center justify-center leading-none ring-2 ring-white dark:ring-[#141E1B] tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Thông báo từ Sổ Chi Tiêu"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-4">
          {/* Thanh tác vụ đầu modal */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            <p className="text-xs text-[#5E746C] dark:text-[#93ABA1]">
              {unreadCount > 0
                ? `Bạn có ${unreadCount} thông báo mới chưa đọc`
                : 'Cập nhật tính năng mới & thông báo từ chủ dự án'}
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleReadAll}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#2D7A63] dark:text-[#5CC9A7] hover:underline disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Đọc tất cả
              </button>
            )}
          </div>

          {loading ? (
            <Skeleton rows={3} />
          ) : announcements.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#2D7A63] dark:text-[#5CC9A7] flex items-center justify-center mx-auto">
                <Bell className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC]">Chưa có thông báo nào</p>
              <p className="text-xs text-[#6B8279] dark:text-[#93ABA1]">
                Khi chủ dự án cập nhật tính năng mới, thông báo sẽ hiện tại đây.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {announcements.map((item) => {
                const meta = TYPE_META[item.type] || TYPE_META.feature
                const Icon = meta.icon
                return (
                  <div
                    key={item.id}
                    onClick={() => handleReadItem(item)}
                    className={`p-4 rounded-xl border transition cursor-pointer ${
                      item.is_read
                        ? 'bg-white dark:bg-[#101815] border-[#E4ECE8] dark:border-[#22322C]'
                        : 'bg-[#F3FAF7] dark:bg-[#162923] border-[#B4D8CA] dark:border-[#2E574A]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${meta.cls}`}>
                          <Icon className="w-3 h-3" />
                          {meta.label}
                        </span>
                        {item.version && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-[#22322C] text-[#4E645C] dark:text-[#B4C8C0]">
                            {item.version}
                          </span>
                        )}
                        {!item.is_read && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D93838] dark:text-[#F06A6A]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D93838] dark:bg-[#F06A6A]" />
                            Mới
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#6B8279] dark:text-[#8CA49A] tabular-nums shrink-0">
                        {formatDateTime(item.created_at)}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC] mt-2 leading-snug">
                      {item.title}
                    </h4>
                    <p className="text-xs text-[#4E645C] dark:text-[#B4C8C0] mt-1.5 whitespace-pre-line leading-relaxed">
                      {item.content}
                    </p>
                  </div>
                )
              })}
            </div>
          )}

          {/* Nút chuyển nhanh sang Góp ý & Đánh giá */}
          {onOpenFeedback && (
            <div className="pt-3 border-t border-[#ECF2EF] dark:border-[#1E2D28] flex items-center justify-between gap-2">
              <span className="text-xs text-[#5E746C] dark:text-[#93ABA1]">Bạn có ý tưởng tính năng mới?</span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  onOpenFeedback()
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF3F0] dark:bg-[#183028] hover:bg-[#DCEBE5] dark:hover:bg-[#1F3D33] text-xs font-bold text-[#236350] dark:text-[#6EE7B7] transition"
              >
                <Star className="w-3.5 h-3.5" />
                Góp ý & Đánh giá
              </button>
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
