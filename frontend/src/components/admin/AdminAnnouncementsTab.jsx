/**
 * ============================================================================
 * AdminAnnouncementsTab.jsx — Tab Đăng & Quản lý Thông báo cập nhật cho User
 * ============================================================================
 * Khi Admin đăng thông báo mới tại đây:
 *  - Chuông thông báo ở giao diện mọi người dùng sẽ tự hiện badge số chưa đọc.
 *  - Bấm vào chuông sẽ mở chi tiết bản cập nhật / tính năng mới này.
 *  - Admin theo dõi được số người dùng đã đọc (`read_count / totalUsers`) và xóa tin cũ.
 */

import { useState } from 'react'
import toast from 'react-hot-toast'
import { Eye, Megaphone, Send, Sparkles, Trash2, Wrench } from 'lucide-react'
import { adminService } from '../../services/adminService'
import Skeleton from '../ui/Skeleton'

const TYPE_OPTIONS = [
  { value: 'feature', label: 'Tính năng mới', icon: Sparkles, cls: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]' },
  { value: 'update', label: 'Cập nhật / Sửa lỗi', icon: Wrench, cls: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300' },
  { value: 'notice', label: 'Thông báo chung', icon: Megaphone, cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300' },
]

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

export default function AdminAnnouncementsTab({ announcementData, loading, onRefresh }) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [type, setType] = useState('feature')
  const [version, setVersion] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const announcements = announcementData?.announcements || []
  const totalUsers = announcementData?.totalUsers || 0

  const handlePublish = async (e) => {
    e.preventDefault()
    if (title.trim().length < 3) {
      return toast.error('Tiêu đề tối thiểu 3 ký tự')
    }
    if (content.trim().length < 5) {
      return toast.error('Nội dung tối thiểu 5 ký tự')
    }

    setPublishing(true)
    try {
      const res = await adminService.createAnnouncement({
        title: title.trim(),
        content: content.trim(),
        type,
        version: version.trim(),
      })
      toast.success(res.message || 'Đã đăng thông báo tới tất cả người dùng')
      setTitle('')
      setContent('')
      setVersion('')
      window.dispatchEvent(new Event('announcements-updated'))
      onRefresh?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể đăng thông báo')
    } finally {
      setPublishing(false)
    }
  }

  const handleDelete = async (id) => {
    setDeletingId(id)
    try {
      await adminService.deleteAnnouncement(id)
      toast.success('Đã xóa thông báo')
      window.dispatchEvent(new Event('announcements-updated'))
      onRefresh?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không xóa được thông báo')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Form đăng thông báo cập nhật mới */}
      <form onSubmit={handlePublish} className="ledger-card p-5 rounded-2xl space-y-4">
        <div className="flex items-center gap-2 pb-2.5 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
          <Megaphone className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7]" />
          <h3 className="text-base font-bold text-[#1F2E29] dark:text-[#E7F0EC]">
            Đăng thông báo cập nhật cho tất cả người dùng
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-1">
              Loại thông báo
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition ${
                    type === opt.value
                      ? 'border-[#2D7A63] dark:border-[#5CC9A7] bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]'
                      : 'border-[#DCE7E2] dark:border-[#253630] text-[#4E645C] dark:text-[#9BB2A8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-1">
              Phiên bản (tùy chọn)
            </label>
            <input
              type="text"
              maxLength={30}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="VD: v1.3"
              className="w-full px-3 py-2 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-1">
            Tiêu đề thông báo
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Ra mắt tính năng cài App trên điện thoại & Góp ý 5 sao"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-1">
            Nội dung chi tiết
          </label>
          <textarea
            rows={4}
            required
            maxLength={2000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="- Thêm nút cài đặt Sổ Chi Tiêu trực tiếp ra màn hình chính iPhone/Android&#10;- Bổ sung mục góp ý và đánh giá 1-5 sao..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63] resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={publishing}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {publishing ? 'Đang đăng...' : 'Đăng thông báo lên Chuông của người dùng'}
        </button>
      </form>

      {/* Danh sách các thông báo đã phát hành */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1]">
          Lịch sử thông báo đã gửi ({announcements.length})
        </h3>

        {loading ? (
          <Skeleton rows={3} />
        ) : announcements.length === 0 ? (
          <div className="ledger-card rounded-2xl py-10 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
            Chưa có thông báo nào được đăng
          </div>
        ) : (
          announcements.map((item) => {
            const meta = TYPE_OPTIONS.find((t) => t.value === item.type) || TYPE_OPTIONS[0]
            const Icon = meta.icon
            return (
              <div key={item.id} className="ledger-card p-4 sm:p-5 rounded-2xl space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${meta.cls}`}>
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                    {item.version && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-[#22322C] text-[#4E645C] dark:text-[#B4C8C0]">
                        {item.version}
                      </span>
                    )}
                    <span className="text-xs text-[#6B8279] dark:text-[#8CA49A] tabular-nums">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      title="Số người dùng đã mở đọc thông báo này"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E746C] dark:text-[#93ABA1] tabular-nums"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {item.read_count}/{totalUsers} đã đọc
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-50"
                      title="Xóa thông báo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <h4 className="text-sm font-bold text-[#1F2E29] dark:text-[#E7F0EC]">{item.title}</h4>
                <p className="text-xs text-[#4E645C] dark:text-[#B4C8C0] whitespace-pre-line leading-relaxed">
                  {item.content}
                </p>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
