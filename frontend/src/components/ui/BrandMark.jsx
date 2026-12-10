export default function BrandMark({ size = 36, inverted = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill={inverted ? '#FFFFFF' : '#2D7A63'} />
      <rect
        x="11"
        y="11"
        width="18"
        height="18"
        rx="4"
        stroke={inverted ? '#2D7A63' : '#FFFFFF'}
        strokeWidth="1.9"
      />
      <path
        d="M15.5 17H24.5M15.5 22H20.5"
        stroke={inverted ? '#2D7A63' : '#FFFFFF'}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="24" cy="22" r="1.5" fill={inverted ? '#3C8E75' : '#CBE7DC'} />
    </svg>
  )
}
