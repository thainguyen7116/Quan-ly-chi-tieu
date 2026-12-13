/**
 * ============================================================================
 * FeedbackModal.jsx — Modal Góp ý & Đánh giá 1 đến 5 sao cho người dùng
 * ============================================================================
 * Chức năng:
 *  - Chọn sao trực quan 1–5 sao (hover + click + nhãn mức độ hài lòng).
 *  - Chọn chủ đề góp ý (Tính năng mới / Giao diện / Báo lỗi / Khác) & nhập nội dung.
 *  - Gửi lên `POST /api/feedback` -> thông báo tự động hiện badge số mới bên mục Admin.
 *  - Tab/mục lịch sử "Góp ý đã gửi" để user theo dõi phản hồi trực tiếp từ chủ dự án.
 */

import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { MessageSquareHeart, Send, Star } from 'lucide-react'
import Modal from './ui/Modal'
import { feedbackService } from '../services/feedbackService'

const RATING_LABELS = {
  1: 'Rất chưa hài lòng',
  2: 'Cần cải thiện nhiều',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Rất hài lòng!',
}

const CATEGORIES = [
  { value: 'feature', label: 'Đề xuất tính năng' },
  { value: 'ui', label: 'Giao diện & trải nghiệm' },
  { value: 'bug', label: 'Báo lỗi' },
  { value: 'general', label: 'Góp ý chung' },
]

function formatShortDate(raw) {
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

export default function FeedbackModal({ isOpen, onClose }) {
  const [rating, setRating] = useState(5)
  const [hoverRating, setHoverRating] = useState(0)
  const [category, setCategory] = useState('feature')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [history, setHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const loadMine = () => {
    setLoadingHistory(true)
    feedbackService
      .getMine()
      .then((list) => setHistory(list || []))
      .catch(() => {})
      .finally(() => setLoadingHistory(false))
  }

  useEffect(() => {
    if (!isOpen) return
    setRating(5)
    setHoverRating(0)
    setCategory('feature')
    setContent('')
    loadMine()
  }, [isOpen])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (rating < 1 || rating > 5) {
      return toast.error('Vui lòng chọn từ 1 đến 5 sao')
    }
    if (content.trim().length < 5) {
      return toast.error('Vui lòng nhập nội dung góp ý ít nhất 5 ký tự')
    }

    setSubmitting(true)
    try {
      const res = await feedbackService.submit({
        rating,
        category,
        content: content.trim(),
      })
      toast.success(res.message || 'Cảm ơn bạn đã gửi góp ý!')
      setContent('')
      loadMine()
      // Báo cho badge Admin (nếu đang là Admin tự test) cập nhật ngay
      window.dispatchEvent(new Event('admin-feedback-updated'))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gửi góp ý thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  const activeStar = hoverRating || rating

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Góp ý & Đánh giá" maxWidthClass="sm:max-w-lg">
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Chọn số sao từ 1 đến 5 */}
          <div className="p-4 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630] text-center space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1]">
              Mức độ hài lòng của bạn
            </p>
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStar
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    aria-label={`Đánh giá ${star} sao`}
                    className="p-1 transition-transform hover:scale-110 focus:outline-none"
                  >
                    <Star
                      className={`w-8 h-8 transition-colors ${
                        filled
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-[#C6D6CF] dark:text-[#3A5048]'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
            <p className="text-xs font-bold text-[#236350] dark:text-[#6EE7B7]">
              {activeStar}/5 sao — {RATING_LABELS[activeStar]}
            </p>
          </div>

          {/* Chọn chủ đề góp ý */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-1.5">
              Chủ đề
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setCategory(item.value)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    category === item.value
                      ? 'border-[#2D7A63] dark:border-[#5CC9A7] bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]'
                      : 'border-[#DCE7E2] dark:border-[#253630] text-[#4E645C] dark:text-[#9BB2A8] hover:bg-[#F6F8F7] dark:hover:bg-[#1B2823]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Nội dung góp ý */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-1.5">
              Nội dung góp ý
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Chia sẻ trải nghiệm, lỗi gặp phải hoặc tính năng bạn muốn có thêm..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-sm text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63] resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Đang gửi...' : 'Gửi đánh giá & góp ý'}
          </button>
        </form>

        {/* Lịch sử góp ý đã gửi của người dùng */}
        {!loadingHistory && history.length > 0 && (
          <div className="pt-4 border-t border-[#ECF2EF] dark:border-[#1E2D28] space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] flex items-center gap-1.5">
              <MessageSquareHeart className="w-3.5 h-3.5 text-[#2D7A63] dark:text-[#5CC9A7]" />
              Góp ý bạn đã gửi ({history.length})
            </p>
            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {history.map((fb) => (
                <div
                  key={fb.id}
                  className="p-3 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#E4ECE8] dark:border-[#253630] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= fb.rating ? 'fill-amber-400 text-amber-400' : 'text-[#CBD8D2] dark:text-[#3A5048]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#6B8279] dark:text-[#8CA49A] tabular-nums">
                      {formatShortDate(fb.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-[#1F2E29] dark:text-[#E7F0EC] whitespace-pre-line">{fb.content}</p>
                  {fb.admin_reply && (
                    <div className="mt-1.5 p-2.5 rounded-lg bg-[#EAF3F0] dark:bg-[#183028] border border-[#CBE0D8] dark:border-[#2B4C41] text-xs text-[#1F5B48] dark:text-[#8AE5C5]">
                      <span className="font-bold">Phản hồi từ Sổ Chi Tiêu: </span>
                      {fb.admin_reply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
