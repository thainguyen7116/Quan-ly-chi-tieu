export default function BrandMark({ size = 34, dark = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill={dark ? '#FFFFFF' : '#14181F'} />
      <rect
        x="10"
        y="10"
        width="16"
        height="16"
        rx="3"
        stroke={dark ? '#14181F' : '#F4F4F0'}
        strokeWidth="1.8"
      />
      <path
        d="M14 15.5H22"
        stroke={dark ? '#146C43' : '#34D399'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M14 20.5H18.5"
        stroke={dark ? '#14181F' : '#F4F4F0'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="22" cy="20.5" r="1.5" fill={dark ? '#146C43' : '#34D399'} />
    </svg>
  )
}
