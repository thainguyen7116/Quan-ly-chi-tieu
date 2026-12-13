/**
 * ============================================================================
 * Guide.jsx — Trang Hướng dẫn sử dụng chi tiết cho người mới (Route `/guide`)
 * ============================================================================
 * Thiết kế dành riêng cho người lần đầu dùng web (ngôn ngữ đời thường, không
 * thuật ngữ kỹ thuật):
 *  - Xem được cả trước khi đăng nhập (từ trang Login) lẫn sau khi đăng nhập
 *    (từ Sidebar Desktop và trang Cài đặt).
 *  - Tóm tắt 4 bước dùng trong tháng + mục lục bấm nhảy nhanh từng phần.
 *  - Đầy đủ 7 mục kèm 10 ảnh chụp màn hình có khung khoanh đỏ đánh số 1, 2, 3...
 *    (bấm vào ảnh bất kỳ để phóng to rõ nét trên cả điện thoại và máy tính).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Smartphone,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import BrandMark from '../components/ui/BrandMark'

const QUICK_STEPS = [
  {
    step: 'Bước 1',
    title: 'Thiết lập Ví tiền',
    desc: 'Nhập số tiền mặt đang có trong bóp và số dư trong thẻ ngân hàng ngay ngày đầu.',
  },
  {
    step: 'Bước 2',
    title: 'Lập Kế hoạch tháng',
    desc: 'Dự tính trước mỗi tháng tiêu tối đa bao nhiêu cho Ăn uống, Mua sắm, Đi lại...',
  },
  {
    step: 'Bước 3',
    title: 'Ghi thu chi mỗi ngày',
    desc: 'Vừa mua đồ hay nhận lương xong bấm dấu + ghi liền (chỉ mất ~10 giây).',
  },
  {
    step: 'Bước 4',
    title: 'Xem Tổng quan cuối tuần',
    desc: 'Xem biểu đồ biết ngay tiền đi đâu nhiều nhất và có đang vượt kế hoạch không.',
  },
]

const TOC_ITEMS = [
  { id: 'phan-1', label: '1. Đăng ký & Đăng nhập' },
  { id: 'phan-2', label: '2. Tiền mặt & Ngân hàng' },
  { id: 'phan-3', label: '3. Kế hoạch Ngân sách' },
  { id: 'phan-4', label: '4. Ghi thu chi hằng ngày' },
  { id: 'phan-5', label: '5. Sổ giao dịch' },
  { id: 'phan-6', label: '6. Màn hình Tổng quan' },
  { id: 'phan-7', label: '7. Cài đặt & Tiện ích' },
  { id: 'meo-hay', label: 'Mẹo cho người mới' },
]

function GuideFigure({ src, caption, onZoom }) {
  return (
    <figure className="my-4 space-y-2">
      <button
        type="button"
        onClick={() => onZoom({ src, caption })}
        className="group relative block w-full overflow-hidden rounded-2xl border border-[#DCE7E2] dark:border-[#253630] bg-[#F6F8F7] dark:bg-[#101815] text-left focus:outline-none focus:ring-2 focus:ring-[#2D7A63]"
      >
        <img
          src={src}
          alt={caption}
          loading="lazy"
          className="w-full h-auto block transition duration-200 group-hover:scale-[1.008]"
        />
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141E1B]/80 text-white text-[11px] font-semibold backdrop-blur-xs shadow-sm">
          <ZoomIn className="w-3.5 h-3.5" />
          Bấm để phóng to
        </span>
      </button>
      <figcaption className="text-xs text-center text-[#5E746C] dark:text-[#93ABA1] italic px-2">
        {caption}
      </figcaption>
    </figure>
  )
}

function NumberedCallouts({ items }) {
  return (
    <ul className="space-y-2.5 text-sm text-[#1F2E29] dark:text-[#D9E8E2]">
      {items.map((item, idx) => (
        <li key={idx} className="flex items-start gap-2.5">
          <span className="mt-0.5 w-6 h-6 rounded-full bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-[#C93B3B] dark:text-[#F06A6A] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
            {item.num}
          </span>
          <p className="leading-relaxed">
            <strong className="text-[#182920] dark:text-[#E7F0EC]">{item.title}:</strong> {item.desc}
          </p>
        </li>
      ))}
    </ul>
  )
}

function ExampleBox({ title = 'Ví dụ thực tế', children }) {
  return (
    <div className="p-4 rounded-xl bg-[#EAF3F0]/75 dark:bg-[#162923] border-l-4 border-[#2D7A63] dark:border-[#5CC9A7] space-y-2 text-sm text-[#1F2E29] dark:text-[#D9E8E2]">
      <p className="text-xs font-bold uppercase tracking-wider text-[#236350] dark:text-[#6EE7B7] flex items-center gap-1.5">
        <Lightbulb className="w-3.5 h-3.5" />
        {title}
      </p>
      <div className="space-y-1.5 leading-relaxed">{children}</div>
    </div>
  )
}

function ImageZoomLightbox({ image, onClose }) {
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const stageRef = useRef(null)
  const imgRef = useRef(null)
  const gestureRef = useRef({
    mode: 'none',
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    startDist: 0,
    startScale: 1,
    lastTap: 0,
  })

  // Giới hạn vùng kéo để người dùng xem được hết 4 góc ảnh nhưng không kéo trôi ảnh khỏi màn hình
  const clampOffset = useCallback((x, y, nextScale) => {
    if (nextScale <= 1) return { x: 0, y: 0 }
    const imgEl = imgRef.current
    const stageEl = stageRef.current
    const baseW = imgEl ? imgEl.offsetWidth : stageEl?.clientWidth || window.innerWidth
    const baseH = imgEl ? imgEl.offsetHeight : stageEl?.clientHeight || window.innerHeight
    const maxX = Math.max(0, (baseW * nextScale - Math.min(baseW, window.innerWidth - 24)) / 2 + 40)
    const maxY = Math.max(0, (baseH * nextScale - Math.min(baseH, window.innerHeight - 140)) / 2 + 40)
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    }
  }, [])

  const applyScale = useCallback(
    (next) => {
      const clamped = Math.max(1, Math.min(4, Math.round(next * 100) / 100))
      setScale(clamped)
      setOffset((prev) => clampOffset(prev.x, prev.y, clamped))
    },
    [clampOffset]
  )

  const resetZoom = useCallback(() => {
    setScale(1)
    setOffset({ x: 0, y: 0 })
  }, [])

  // Khóa cuộn nền & hỗ trợ nhấn Escape để đóng hộp xem ảnh
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === '+' || e.key === '=') applyScale(scale + 0.5)
      else if (e.key === '-') applyScale(scale - 0.5)
      else if (e.key === '0') resetZoom()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [applyScale, onClose, resetZoom, scale])

  // Xử lý cử chỉ cảm ứng trên điện thoại: chụm 2 ngón phóng to/thu nhỏ, chạm đúp để zoom nhanh, kéo 1 ngón để di chuyển ảnh
  const handleTouchStart = (e) => {
    const g = gestureRef.current
    if (e.touches.length === 2) {
      const [t1, t2] = e.touches
      g.mode = 'pinch'
      g.startDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1
      g.startScale = scale
      setIsDragging(true)
      return
    }
    if (e.touches.length === 1) {
      const now = Date.now()
      const touch = e.touches[0]
      if (now - g.lastTap < 280) {
        g.lastTap = 0
        if (scale > 1.05) {
          resetZoom()
        } else {
          setScale(2.4)
          setOffset({ x: 0, y: 0 })
        }
        return
      }
      g.lastTap = now
      if (scale > 1) {
        g.mode = 'pan'
        g.startX = touch.clientX
        g.startY = touch.clientY
        g.originX = offset.x
        g.originY = offset.y
        setIsDragging(true)
      }
    }
  }

  const handleTouchMove = (e) => {
    const g = gestureRef.current
    if (g.mode === 'pinch' && e.touches.length === 2) {
      const [t1, t2] = e.touches
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)
      const nextScale = Math.max(1, Math.min(4, g.startScale * (dist / g.startDist)))
      setScale(nextScale)
      setOffset((prev) => clampOffset(prev.x, prev.y, nextScale))
      return
    }
    if (g.mode === 'pan' && e.touches.length === 1 && scale > 1) {
      const touch = e.touches[0]
      const nx = g.originX + (touch.clientX - g.startX)
      const ny = g.originY + (touch.clientY - g.startY)
      setOffset(clampOffset(nx, ny, scale))
    }
  }

  const handleTouchEnd = (e) => {
    const g = gestureRef.current
    if (e.touches.length === 1 && scale > 1) {
      // Đang nhấc 1 ngón sau khi chụm -> chuyển mượt sang kéo bằng ngón còn lại để ảnh không giật
      const touch = e.touches[0]
      g.mode = 'pan'
      g.startX = touch.clientX
      g.startY = touch.clientY
      g.originX = offset.x
      g.originY = offset.y
      return
    }
    if (e.touches.length === 0) {
      g.mode = 'none'
      setIsDragging(false)
      if (scale <= 1.04) resetZoom()
    }
  }

  // Hỗ trợ kéo ảnh & cuộn con lăn phóng to trên máy tính
  const handleMouseDown = (e) => {
    if (scale <= 1) return
    e.preventDefault()
    const g = gestureRef.current
    g.mode = 'pan'
    g.startX = e.clientX
    g.startY = e.clientY
    g.originX = offset.x
    g.originY = offset.y
    setIsDragging(true)
  }

  const handleMouseMove = (e) => {
    const g = gestureRef.current
    if (g.mode !== 'pan' || scale <= 1) return
    const nx = g.originX + (e.clientX - g.startX)
    const ny = g.originY + (e.clientY - g.startY)
    setOffset(clampOffset(nx, ny, scale))
  }

  const handleMouseUp = () => {
    gestureRef.current.mode = 'none'
    setIsDragging(false)
  }

  // Gắn sự kiện cuộn con lăn chuột không passive để phóng to/thu nhỏ mượt trên máy tính mà không cuộn nền
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.35 : -0.35
      applyScale(scale + delta)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [applyScale, scale])

  const handleDoubleClick = () => {
    if (scale > 1.05) resetZoom()
    else {
      setScale(2.4)
      setOffset({ x: 0, y: 0 })
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/92 flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh minh họa phóng to"
    >
      {/* Thanh công cụ trên cùng: nút Thu nhỏ, phần trăm phóng to, Phóng to, Đặt lại & Đóng */}
      <div
        className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-black/50 border-b border-white/10 shrink-0"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyScale(scale - 0.5)}
            disabled={scale <= 1}
            aria-label="Thu nhỏ"
            className="p-2 rounded-full bg-white/12 hover:bg-white/22 text-white disabled:opacity-35 transition"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            title="Đưa về kích thước gốc"
            className="px-2.5 py-1.5 rounded-full bg-white/12 hover:bg-white/22 text-white text-xs font-bold tabular-nums min-w-[56px] transition"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            onClick={() => applyScale(scale + 0.5)}
            disabled={scale >= 4}
            aria-label="Phóng to"
            className="p-2 rounded-full bg-white/12 hover:bg-white/22 text-white disabled:opacity-35 transition"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {scale > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              aria-label="Đặt lại kích thước"
              className="p-2 rounded-full bg-white/12 hover:bg-white/22 text-white transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng ảnh phóng to"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
        >
          <X className="w-4 h-4" />
          Đóng
        </button>
      </div>

      {/* Vùng hiển thị ảnh tương tác (hỗ trợ chụm 2 ngón phóng to + kéo xem mọi chi tiết) */}
      <div
        ref={stageRef}
        onClick={(e) => {
          if (e.target === e.currentTarget && scale <= 1) onClose()
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        style={{ touchAction: 'none' }}
        className={`flex-1 overflow-hidden flex items-center justify-center p-2 sm:p-5 ${
          scale > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
      >
        <img
          ref={imgRef}
          src={image.src}
          alt={image.caption}
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 160ms ease-out',
            willChange: 'transform',
          }}
          className="max-h-full max-w-full w-auto h-auto rounded-xl shadow-2xl object-contain pointer-events-none"
        />
      </div>

      {/* Chú thích ảnh & gợi ý thao tác phóng to ở cạnh dưới */}
      <div
        className="px-4 py-3 bg-black/50 border-t border-white/10 text-center space-y-1 shrink-0"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <p className="text-xs sm:text-sm text-white/95 max-w-2xl mx-auto">{image.caption}</p>
        <p className="text-[11px] text-white/60">
          Chụm 2 ngón, chạm đúp hoặc bấm nút + / − để phóng to tối đa 400% · Kéo tay để xem chi tiết
        </p>
      </div>
    </div>,
    document.body
  )
}

export default function Guide() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [zoomedImg, setZoomedImg] = useState(null)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (!zoomedImg) return
    const onKey = (e) => {
      if (e.key === 'Escape') setZoomedImg(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomedImg])

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate(user ? '/' : '/login')
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] dark:bg-[#0D1412] text-[#1F2E29] dark:text-[#E7F0EC] transition-colors">
      {/* Thanh tiêu đề cố định phía trên để dễ quay lại ứng dụng */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#141E1B]/95 backdrop-blur-md border-b border-[#DCE7E2] dark:border-[#253630]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-[#F6F8F7] dark:bg-[#192622] hover:bg-[#EAF3F0] dark:hover:bg-[#1F352E] text-xs font-bold text-[#1F2E29] dark:text-[#E7F0EC] transition shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Quay lại
            </button>
            <Link to={user ? '/' : '/login'} className="flex items-center gap-2 min-w-0">
              <BrandMark size={28} />
              <span className="text-sm sm:text-base font-bold text-[#2D7A63] dark:text-[#5CC9A7] truncate">
                Hướng dẫn sử dụng
              </span>
            </Link>
          </div>

          <Link
            to={user ? '/' : '/login'}
            className="px-3.5 py-1.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-xs font-bold transition shrink-0"
          >
            {user ? 'Về Tổng quan' : 'Đăng nhập'}
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-16">
        {/* Khối mở đầu thân thiện */}
        <section className="ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold">
            <BookOpen className="w-3.5 h-3.5" />
            Dành cho người mới bắt đầu
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#182920] dark:text-[#E7F0EC] leading-tight">
            Cách sử dụng Sổ Chi Tiêu dễ hiểu trong 5 phút
          </h1>
          <p className="text-sm sm:text-[15px] text-[#4E645C] dark:text-[#A5BBB2] leading-relaxed">
            <strong>Sổ Chi Tiêu</strong> giúp bạn ghi lại tiền thu vào và tiền tiêu ra hằng ngày ngay trên điện thoại
            hoặc máy tính. Thay vì phải cộng trừ bằng tay trên sổ giấy, web tự tính giúp bạn hiện còn bao nhiêu{' '}
            <strong>tiền mặt trong bóp</strong>, còn bao nhiêu <strong>trong tài khoản ngân hàng</strong> và tháng này
            đã tiêu hết bao nhiêu so với dự tính. Trên mỗi hình bên dưới đều có các khung khoanh đỏ đánh số{' '}
            <strong>1, 2, 3...</strong> khớp với từng dòng giải thích.
          </p>

          {/* 4 bước tóm tắt luồng sử dụng */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {QUICK_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630] space-y-1"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#2D7A63] dark:text-[#5CC9A7]">
                  {item.step}
                </span>
                <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">{item.title}</p>
                <p className="text-xs text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          {/* Mục lục bấm nhảy nhanh */}
          <div className="pt-3 border-t border-[#ECF2EF] dark:border-[#1E2D28]">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1] mb-2">
              Bấm để xem nhanh từng mục
            </p>
            <div className="flex flex-wrap gap-2">
              {TOC_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="px-3 py-1.5 rounded-lg bg-[#F4F9F6] dark:bg-[#192622] hover:bg-[#EAF3F0] dark:hover:bg-[#1F352E] border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#236350] dark:text-[#6EE7B7] transition"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* PHẦN 1: ĐĂNG KÝ & ĐĂNG NHẬP */}
        <section id="phan-1" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            1. Tạo tài khoản và Đăng nhập
          </h2>

          <div className="space-y-3 text-sm leading-relaxed text-[#3B4F47] dark:text-[#C5D8D0]">
            <h3 className="text-base font-bold text-[#236350] dark:text-[#6EE7B7]">
              Khi bạn chưa có tài khoản (Đăng ký 3 bước)
            </h3>
            <p>
              Lần đầu mở web, bấm vào dòng <strong>"Đăng ký ngay"</strong> ở cuối khung Đăng nhập để sang màn hình Tạo
              tài khoản:
            </p>
            <ol className="space-y-2 list-decimal pl-5">
              <li>
                <strong>Bước 1 — Nhập Họ tên và Gmail đang dùng:</strong> Gõ họ tên (số 1) và Gmail thật của bạn (số 2)
                rồi bấm <strong>Tiếp tục</strong> (số 3). Nếu gõ nhầm địa chỉ không tồn tại, web sẽ báo ngay để bạn sửa.
              </li>
              <li>
                <strong>Bước 2 — Nhập mã 6 số gửi về Gmail:</strong> Mở hộp thư Gmail trên điện thoại/máy tính lấy mã 6
                chữ số (ví dụ: <code className="font-bold">482916</code>), nhập vào web rồi bấm{' '}
                <strong>Xác thực mã OTP</strong>. <em>(Nếu chưa thấy ở Hộp thư đến, kiểm tra thêm mục Thư rác / Spam).</em>
              </li>
              <li>
                <strong>Bước 3 — Tạo mật khẩu:</strong> Nhập mật khẩu từ 6 ký tự trở lên (2 lần giống nhau) rồi bấm{' '}
                <strong>Hoàn tất đăng ký</strong> là vào dùng ngay.
              </li>
            </ol>
          </div>

          <GuideFigure
            src="/guide/02_register.webp"
            caption="Hình 1: Màn hình đăng ký bước 1 — nhập Họ tên và địa chỉ Gmail thật."
            onZoom={setZoomedImg}
          />

          <div className="space-y-3 pt-2">
            <h3 className="text-base font-bold text-[#236350] dark:text-[#6EE7B7]">
              Đăng nhập những lần sau &amp; lấy lại mật khẩu khi quên
            </h3>
            <GuideFigure
              src="/guide/01_login.webp"
              caption="Hình 2: Màn hình Đăng nhập hằng ngày."
              onZoom={setZoomedImg}
            />
            <NumberedCallouts
              items={[
                {
                  num: 1,
                  title: 'Ô Email và Mật khẩu',
                  desc: 'Gõ Gmail và mật khẩu đã đăng ký. Bấm hình con mắt cuối ô mật khẩu nếu muốn hiện chữ đang gõ.',
                },
                {
                  num: 2,
                  title: 'Quên mật khẩu?',
                  desc: 'Bấm vào đây nếu lỡ quên. Chỉ cần nhập Gmail → nhập mã 6 số gửi về Gmail → đặt mật khẩu mới.',
                },
                { num: 3, title: 'Nút Đăng nhập', desc: 'Bấm để vào màn hình chính.' },
                { num: 4, title: 'Đăng ký ngay', desc: 'Bấm để tạo một tài khoản mới.' },
              ]}
            />
          </div>
        </section>

        {/* PHẦN 2: VÍ TIỀN MẶT & NGÂN HÀNG */}
        <section id="phan-2" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            2. Việc đầu tiên: Thiết lập Ví Tiền mặt và Ngân hàng
          </h2>

          <p className="text-sm leading-relaxed text-[#3B4F47] dark:text-[#C5D8D0]">
            Vừa tạo tài khoản xong, web tự tạo sẵn 2 ví là <strong>Tiền mặt</strong> và <strong>Ngân hàng</strong>{' '}
            (đều đang ở mức 0 đ). Hiểu rõ 2 ví này ngay từ đầu sẽ giúp sổ sách luôn khớp đúng tiền thật bên ngoài:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630]">
              <p className="font-bold text-[#182920] dark:text-[#E7F0EC] mb-1">💵 Ví Tiền mặt</p>
              <p className="text-xs text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">
                Tiền giấy trong bóp/túi. Dùng khi mua rau ngoài chợ, ăn sáng, gửi xe, đổ xăng trả tiền mặt.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630]">
              <p className="font-bold text-[#182920] dark:text-[#E7F0EC] mb-1">🏦 Ví Ngân hàng</p>
              <p className="text-xs text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">
                Tiền trong thẻ ATM / app ngân hàng. Dùng khi nhận lương chuyển khoản, trả tiền nhà, quét mã QR.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630]">
              <p className="font-bold text-[#182920] dark:text-[#E7F0EC] mb-1">📱 Ví điện tử</p>
              <p className="text-xs text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">
                Nếu hay dùng MoMo, ZaloPay... bạn bấm <strong>+ Thêm ví mới</strong> để theo dõi riêng rất gọn.
              </p>
            </div>
          </div>

          <GuideFigure
            src="/guide/07_wallets.webp"
            caption="Hình 3: Trang Ví tiền tách bạch rõ Tiền mặt, Ngân hàng và Ví điện tử."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              {
                num: 1,
                title: 'Nút ⇄ Chuyển tiền',
                desc: 'Dùng mỗi khi rút ATM từ Ngân hàng ra Tiền mặt, hoặc nạp tiền từ Ngân hàng vào MoMo.',
              },
              {
                num: 2,
                title: 'Nút + Thêm ví mới',
                desc: 'Tạo thêm thẻ ngân hàng thứ hai hoặc ví điện tử (MoMo, ZaloPay...).',
              },
              {
                num: 3,
                title: 'Tổng tài sản hiện có',
                desc: 'Web tự cộng số tiền của tất cả các ví lại để bạn biết tổng tiền mình đang có.',
              },
              {
                num: 4,
                title: 'Danh sách từng ví',
                desc: 'Bấm "Sửa" để nhập số tiền đang có sẵn ban đầu hoặc đổi tên ví (VD: Ngân hàng Vietcombank).',
              },
            ]}
          />

          <ExampleBox title="Ví dụ chuẩn khi dùng Tiền mặt & Ngân hàng (rất quan trọng)">
            <p>
              <strong>1. Nhận lương chuyển khoản 12.000.000 đ:</strong> Ghi khoản <strong>Thu nhập</strong> 12.000.000 đ,
              chọn ví <strong>Ngân hàng</strong> → số dư Ngân hàng tự cộng thêm 12 triệu.
            </p>
            <p>
              <strong>2. Rút ATM 2.500.000 đ tiền mặt bỏ bóp:</strong> Lúc này <strong>KHÔNG</strong> ghi là Chi tiêu
              (vì bạn chưa mua gì cả!), mà vào <strong>Ví tiền → bấm ⇄ Chuyển tiền</strong> → Từ ví Ngân hàng sang ví
              Tiền mặt 2.500.000 đ → Ngân hàng giảm 2,5 triệu, Tiền mặt tăng 2,5 triệu, tổng chi tháng không bị tính oan.
            </p>
            <p>
              <strong>3. Trả cơm trưa 55.000 đ tiền giấy:</strong> Ghi <strong>Chi tiêu</strong> chọn ví{' '}
              <strong>Tiền mặt</strong>. Đóng tiền nhà 3.500.000 đ chuyển khoản thì chọn ví <strong>Ngân hàng</strong>.
            </p>
          </ExampleBox>
        </section>

        {/* PHẦN 3: KẾ HOẠCH NGÂN SÁCH */}
        <section id="phan-3" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            3. Việc thứ hai đầu tháng: Lập kế hoạch Ngân sách
          </h2>

          <p className="text-sm leading-relaxed text-[#3B4F47] dark:text-[#C5D8D0]">
            Nhiều người mới hay nhầm giữa <strong>Ngân sách</strong> và <strong>Giao dịch</strong>. Bạn chỉ cần nhớ đơn
            giản: <strong>Ngân sách</strong> là <em>kế hoạch dự tính từ đầu tháng</em> (VD: tháng này chỉ tiêu tối đa
            2.800.000 đ tiền Ăn uống), còn <strong>Giao dịch</strong> là <em>số tiền thực tế bạn vừa chi mỗi ngày</em>.
          </p>

          <GuideFigure
            src="/guide/08_budgets.webp"
            caption="Hình 4: Trang Ngân sách tự đối chiếu số thực chi với kế hoạch và thu nhập tháng."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              {
                num: 1,
                title: 'Nút + Đặt ngân sách',
                desc: 'Lập hạn mức cho từng mục chi (Ăn uống, Mua sắm, Đi lại...). Nếu tổng kế hoạch vượt quá thu nhập tháng, web sẽ báo đỏ nhắc ngay.',
              },
              {
                num: 2,
                title: 'Khung cảnh báo tự động',
                desc: 'Hiện ngay đầu trang khi có mục nào bạn đã tiêu lố kế hoạch hoặc tổng kế hoạch cao hơn lương tháng.',
              },
              {
                num: 3,
                title: 'Khung tổng hợp (bấm vào xem chi tiết)',
                desc: '3 mục có mũi tên (›) đều bấm vào được: "Thu nhập tháng ›", "Tổng kế hoạch ›" và "Thực tế đã chi ›".',
              },
              {
                num: 4,
                title: 'Các thẻ theo dõi từng mục',
                desc: 'Thanh màu xanh là trong kế hoạch (<70%), màu vàng là sắp vượt (70–99%), màu đỏ là đã vượt mức (≥100%). Góc dưới thẻ còn tính sẵn mỗi ngày còn được tiêu khoảng bao nhiêu.',
              },
            ]}
          />

          <GuideFigure
            src="/guide/09_budgets_spent_detail.webp"
            caption='Hình 5: Bấm thẳng vào "Thực tế đã chi ›" để biết chính xác từng lần trả tiền cụ thể.'
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              {
                num: 1,
                title: 'Tổng số tiền đã chi',
                desc: 'Tổng số tiền thực tế đã chi trong các mục có lập kế hoạch.',
              },
              {
                num: 2,
                title: 'Chi tiết từng danh mục & khoản ngoài kế hoạch',
                desc: 'Hiện rõ từng mục đã tiêu ngày nào, ví nào, ghi chú gì. Những khoản chưa đặt ngân sách sẽ tách riêng ở mục "Khoản chi ngoài kế hoạch" bên dưới.',
              },
            ]}
          />
        </section>

        {/* PHẦN 4: GHI GIAO DỊCH HẰNG NGÀY */}
        <section id="phan-4" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            4. Thao tác hằng ngày: Ghi mỗi khoản vừa chi hoặc vừa thu
          </h2>

          <p className="text-sm leading-relaxed text-[#3B4F47] dark:text-[#C5D8D0]">
            Mỗi khi thanh toán xong (ăn sáng, mua đồ, đổ xăng, đóng tiền điện) hoặc nhận tiền (lương, thưởng, người thân
            gửi), bạn bấm nút xanh <strong>+ Ghi giao dịch mới</strong> ở góc trên bên trái *(trên điện thoại là nút
            tròn dấu <strong>+</strong> ở chính giữa thanh dưới đáy)*.
          </p>

          <GuideFigure
            src="/guide/05_add_transaction.webp"
            caption="Hình 6: Hộp thoại Thêm giao dịch — tự cảnh báo ngay khi khoản sắp nhập gần chạm hoặc vượt kế hoạch tháng."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              {
                num: 1,
                title: 'Chọn Chi tiêu hoặc Thu nhập',
                desc: 'Tiền bỏ ra mua sắm/ăn uống thì chọn "Chi tiêu"; tiền nhận vào thì bấm sang "Thu nhập".',
              },
              {
                num: 2,
                title: 'Nhập số tiền & xem nhắc nhở ngân sách',
                desc: 'Gõ số tiền hoặc bấm nhanh nút 20k, 50k, 100k, 200k, 500k. Nếu khoản này làm sắp chạm hoặc vượt kế hoạch tháng, dòng cảnh báo sẽ hiện ngay bên dưới ô tiền.',
              },
              {
                num: 3,
                title: 'Chọn Danh mục',
                desc: 'Chọn đúng mục bạn vừa chi. Muốn tạo mục riêng (VD: "Tiền học cho con"), bấm ô nét đứt "+ Thêm mục chi".',
              },
              {
                num: 4,
                title: 'Chọn đúng Ví tiền, Ngày, Ghi chú rồi Lưu',
                desc: 'Nhớ chọn đúng ví vừa dùng trả tiền (Tiền mặt, Ngân hàng hay MoMo), thêm vài chữ ghi chú cho dễ nhớ rồi bấm "Lưu giao dịch".',
              },
            ]}
          />

          <ExampleBox>
            <p>
              • Sáng mua ly cà phê sữa đá <strong>45.000 đ</strong> quét MoMo → bấm <strong>+</strong>, gõ 45000, chọn{' '}
              <strong>Cà phê</strong>, chọn ví <strong>Ví MoMo</strong> → bấm <strong>Lưu</strong>.
            </p>
            <p>
              • Trưa ăn cơm <strong>55.000 đ</strong> trả tiền giấy → bấm <strong>+</strong>, gõ 55000, chọn{' '}
              <strong>Ăn uống</strong>, chọn ví <strong>Tiền mặt</strong>, ghi chú "Cơm trưa" → bấm <strong>Lưu</strong>.
            </p>
          </ExampleBox>
        </section>

        {/* PHẦN 5: SỔ GIAO DỊCH */}
        <section id="phan-5" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            5. Xem lại lịch sử hoặc sửa khi ghi nhầm (Sổ giao dịch)
          </h2>

          <p className="text-sm leading-relaxed text-[#3B4F47] dark:text-[#C5D8D0]">
            Muốn kiểm tra lại tuần trước mình đã mua gì, hoặc lỡ gõ nhầm số tiền / chọn nhầm ví Tiền mặt thành Ngân hàng?
            Bạn chỉ cần mở <strong>Sổ giao dịch</strong> ở thanh menu.
          </p>

          <GuideFigure
            src="/guide/06_transactions.webp"
            caption="Hình 7: Trang Sổ giao dịch liệt kê chi tiết từng khoản gom theo ngày."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              { num: 1, title: 'Quản lý danh mục', desc: 'Thêm, đổi tên, đổi màu hoặc xóa các danh mục bạn tự tạo.' },
              {
                num: 2,
                title: 'Ô tìm kiếm',
                desc: 'Gõ vài chữ gợi nhớ (như "cơm trưa", "xăng", "áo khoác") để tìm ngay khoản cũ.',
              },
              {
                num: 3,
                title: 'Nút Bộ lọc',
                desc: 'Lọc riêng Chi tiêu / Thu nhập / Chuyển ví, lọc riêng 1 ví hoặc theo khoảng ngày tùy chọn.',
              },
              {
                num: 4,
                title: 'Tổng Thu / Chi thực tế',
                desc: 'Hiển thị tổng số giao dịch cùng tổng tiền Thu (+) và Chi (-) thực tế trong tháng.',
              },
              {
                num: 5,
                title: 'Nút Sửa và Xóa',
                desc: 'Sửa lại số tiền/ví hoặc xóa khoản ghi nhầm — số dư các ví liên quan sẽ tự động hoàn lại chính xác.',
              },
            ]}
          />
        </section>

        {/* PHẦN 6: TỔNG QUAN */}
        <section id="phan-6" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            6. Theo dõi bức tranh tài chính trên màn hình Tổng quan
          </h2>

          <p className="text-sm leading-relaxed text-[#3B4F47] dark:text-[#C5D8D0]">
            Cuối tuần hoặc cuối tháng, bạn chỉ cần bấm vào <strong>logo Sổ Chi Tiêu</strong> ở góc trên bên trái từ bất
            kỳ đâu để quay về màn hình <strong>Tổng quan</strong> xem toàn bộ tình hình tài chính.
          </p>

          <GuideFigure
            src="/guide/03_dashboard.webp"
            caption="Hình 8: Màn hình Tổng quan — 3 khung tổng tiền mặc định được che bằng dấu chấm để giữ riêng tư."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              { num: 1, title: 'Logo Sổ Chi Tiêu', desc: 'Bấm vào đây từ bất kỳ trang nào để quay nhanh về Tổng quan.' },
              { num: 2, title: 'Nút + Ghi giao dịch mới', desc: 'Lối tắt ghi nhanh một khoản thu hoặc chi mới.' },
              { num: 3, title: 'Chọn tháng (‹ ›)', desc: 'Chuyển qua lại để xem lại số liệu của các tháng trước.' },
              {
                num: 4,
                title: '3 khung tiền tổng',
                desc: 'Tổng số dư hiện tại (bấm vào để qua thẳng Ví tiền), Tổng thu tháng và Tổng chi tháng.',
              },
              {
                num: 5,
                title: 'Biểu tượng con mắt',
                desc: 'Chỉ riêng 3 khung tổng này mặc định che số tiền để tránh người ngồi cạnh nhìn thấy. Bấm vào con mắt để xem hoặc ẩn lại.',
              },
            ]}
          />

          <GuideFigure
            src="/guide/04_dashboard_full.webp"
            caption="Hình 9: Kéo xuống nửa dưới trang Tổng quan để xem biểu đồ phân tích và ngân sách."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              {
                num: 1,
                title: 'Biểu đồ tròn Cơ cấu chi tiêu',
                desc: 'Nhìn một phát biết ngay tháng này mục nào chiếm nhiều phần trăm nhất.',
              },
              { num: 2, title: 'Giao dịch gần đây', desc: 'Xem nhanh 5 khoản vừa phát sinh mới nhất.' },
              {
                num: 3,
                title: 'Xu hướng Thu – Chi 6 tháng',
                desc: 'So sánh cột xanh (Thu) và cột đỏ (Chi) qua từng tháng để xem mình tích lũy có đều không.',
              },
              { num: 4, title: 'Theo dõi ngân sách tháng', desc: 'Tóm tắt nhanh 3 mục ngân sách nổi bật trong tháng.' },
            ]}
          />
        </section>

        {/* PHẦN 7: CÀI ĐẶT & TIỆN ÍCH MỚI */}
        <section id="phan-7" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-4">
          <h2 className="text-xl font-bold text-[#182920] dark:text-[#E7F0EC] pb-3 border-b border-[#ECF2EF] dark:border-[#1E2D28]">
            7. Tùy chỉnh cá nhân trong Cài đặt &amp; Các tiện ích hay
          </h2>

          <GuideFigure
            src="/guide/10_settings.webp"
            caption="Hình 10: Trang Cài đặt chỉnh giao diện Sáng/Tối, đổi/cắt ảnh đại diện và bảo mật tài khoản."
            onZoom={setZoomedImg}
          />

          <NumberedCallouts
            items={[
              {
                num: 1,
                title: 'Chế độ sáng / Chế độ tối',
                desc: 'Chọn "Chế độ sáng" ban ngày hoặc "Chế độ tối" buổi tối cho dịu mắt. Web tự nhớ lựa chọn này.',
              },
              {
                num: 2,
                title: 'Ảnh đại diện',
                desc: 'Bấm trực tiếp vào hình tròn avatar để xem ảnh phóng to. Bấm nút máy ảnh nhỏ (hoặc "Đổi ảnh") để chọn ảnh từ máy, kéo/thu phóng vừa khung tròn rồi bấm Lưu.',
              },
              { num: 3, title: 'Đổi mật khẩu', desc: 'Nhập mật khẩu cũ và mật khẩu mới 2 lần để đổi bất cứ lúc nào.' },
              {
                num: 4,
                title: 'Chu kỳ lương & tiền tệ',
                desc: 'Chọn ngày thường nhận lương hằng tháng (ngày 1 đến 28) và đơn vị tiền tệ.',
              },
              {
                num: 5,
                title: 'Đăng xuất thiết bị khác',
                desc: 'Nếu lỡ đăng nhập trên máy tính lạ mà quên thoát, bấm nút này để đăng xuất toàn bộ máy khác ngay.',
              },
            ]}
          />

          {/* 3 tiện ích mới bổ sung */}
          <div className="pt-3 border-t border-[#ECF2EF] dark:border-[#1E2D28] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#182920] dark:text-[#E7F0EC]">
                <Smartphone className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7]" />
                Cài thành App
              </div>
              <p className="text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">
                Vào <strong>Cài đặt → Cài đặt thành ứng dụng</strong> (hoặc bấm ngay dưới nút Đăng nhập) để thêm icon ra
                màn hình chính iPhone/Android, mở toàn màn hình như App thật.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#182920] dark:text-[#E7F0EC]">
                <Bell className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7]" />
                Chuông thông báo
              </div>
              <p className="text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">
                Khi có tính năng mới hoặc cập nhật từ chủ dự án, biểu tượng chuông ở góc trên sẽ hiện số đỏ — bấm vào để
                xem chi tiết.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F6F9F8] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630] space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#182920] dark:text-[#E7F0EC]">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                Góp ý 1–5 sao
              </div>
              <p className="text-[#5E746C] dark:text-[#93ABA1] leading-relaxed">
                Cần thêm tính năng hoặc thấy chỗ nào khó dùng? Bấm <strong>Góp ý &amp; Đánh giá</strong> để chấm sao và
                nhắn trực tiếp cho chủ dự án.
              </p>
            </div>
          </div>
        </section>

        {/* MẸO NHỎ CHO NGƯỜI MỚI */}
        <section id="meo-hay" className="scroll-mt-20 ledger-card rounded-2xl p-5 sm:p-7 space-y-3">
          <h2 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC]">Một vài lưu ý nhỏ cho người mới</h2>
          <ul className="space-y-2.5 text-sm text-[#3B4F47] dark:text-[#C5D8D0]">
            {[
              'Ghi ngay trong 10 giây sau khi trả tiền để cuối ngày không bị quên các khoản lặt vặt như gửi xe, mua nước.',
              'Tách bạch rõ Tiền mặt và Ngân hàng, nhớ dùng nút ⇄ Chuyển tiền mỗi khi rút ATM để số dư luôn khớp tiền thật.',
              'Nếu không thấy thư chứa mã 6 số trong Gmail, hãy xem mục Thư rác (Spam) và bấm "Không phải thư rác" 1 lần.',
              'Ghi nhầm đừng ngại sửa — mọi khoản đều bấm Sửa hoặc Xóa được trong Sổ giao dịch, ví tự cộng trừ lại chuẩn xác.',
            ].map((tip, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{tip}</span>
              </li>
            ))}
          </ul>

          <div className="pt-4 flex justify-center">
            <Link
              to={user ? '/' : '/login'}
              className="px-6 py-3 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold shadow-sm transition"
            >
              {user ? 'Bắt đầu ghi chi tiêu ngay →' : 'Đi tới trang Đăng nhập →'}
            </Link>
          </div>
        </section>
      </main>

      {/* Lightbox phóng to & kéo xem chi tiết hình minh họa khi bấm vào ảnh */}
      {zoomedImg && <ImageZoomLightbox image={zoomedImg} onClose={() => setZoomedImg(null)} />}
    </div>
  )
}
