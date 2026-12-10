import { useState } from 'react'
import { formatVND } from '../../utils/format'

function EyeGlyph({ open, className = 'w-4 h-4' }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
        <circle cx="12" cy="12" r="2.8" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8" />
      <path d="M9.5 6.3A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.8 16.8 0 0 1-3.3 4.1" />
      <path d="M6.4 8.2A16.7 16.7 0 0 0 2.5 12s3.5 6 9.5 6a9.6 9.6 0 0 0 3.7-.7" />
    </svg>
  )
}

/**
 * Hiển thị số tiền mặc định ĐANG ẨN (•••••• đ).
 * Mỗi mục có con mắt riêng để người dùng bấm xem/ẩn độc lập.
 */
export default function RevealableMoney({
  amount,
  prefix = '',
  className = '',
  buttonClassName = '',
  iconSize = 'w-4 h-4',
  dark = false,
  controlledRevealed,
  onToggleControlled,
  hideButton = false,
}) {
  const [localRevealed, setLocalRevealed] = useState(false)
  const isControlled = controlledRevealed !== undefined
  const revealed = isControlled ? controlledRevealed : localRevealed

  const handleToggle = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (isControlled) {
      onToggleControlled?.()
    } else {
      setLocalRevealed((v) => !v)
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5 max-w-full">
      <span className={`tabular-nums ${className}`}>
        {revealed ? `${prefix}${formatVND(amount)}` : '•••••• đ'}
      </span>
      {!hideButton && (
        <button
          type="button"
          onClick={handleToggle}
          title={revealed ? 'Ẩn số tiền' : 'Hiện số tiền'}
          aria-label={revealed ? 'Ẩn số tiền' : 'Hiện số tiền'}
          className={`p-1 rounded-md transition shrink-0 ${
            dark
              ? 'text-white/80 hover:text-white hover:bg-white/15'
              : 'text-[#6B8279] dark:text-[#8CA49A] hover:text-[#236350] dark:hover:text-[#6EE7B7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B]'
          } ${buttonClassName}`}
        >
          <EyeGlyph open={revealed} className={iconSize} />
        </button>
      )}
    </span>
  )
}

export { EyeGlyph }
