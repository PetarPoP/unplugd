import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 24, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const PowerIcon = (p: P) => (
  <Svg strokeWidth={2.6} {...p}>
    <path d="M12 3v8" />
    <path d="M6.3 6.8a8 8 0 1 0 11.4 0" />
  </Svg>
)
export const LockIcon = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
)
export const PhoneOffIcon = (p: P) => (
  <Svg {...p}>
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
    <path d="M3 3l18 18" />
  </Svg>
)
export const PhoneOffBigIcon = (p: P) => (
  <Svg {...p}>
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
    <path d="M10.5 18.5h3" />
    <path d="M3 3l18 18" />
  </Svg>
)
export const UsersIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
    <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2" />
  </Svg>
)
export const UserIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6" />
  </Svg>
)
export const UserPlusIcon = (p: P) => (
  <Svg strokeWidth={1.8} {...p}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M3.5 20c.8-3.5 3.4-5.5 6.5-5.5 1.6 0 3 .5 4.2 1.4" />
    <path d="M19 14v6M16 17h6" />
  </Svg>
)
export const BoltIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'} {...p}>
    <path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z" />
  </Svg>
)
export const BookIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 6.5C10 5 7.5 4.5 3.5 4.5v14c4 0 6.5.5 8.5 2 2-1.5 4.5-2 8.5-2v-14c-4 0-6.5.5-8.5 2z" />
    <path d="M12 6.5v14" />
  </Svg>
)
export const FlameIcon = (p: P) => (
  <Svg fill="var(--color-peach)" stroke="none" {...p}>
    <path d="M12 2.5c1 3.5 5.5 5.8 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.6 1.6-4.3 2.7-5.3.3 2.1 1.4 3.2 2.6 3.2-.6-3.2 0-5.8.2-8.4z" />
  </Svg>
)
export const GiftIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="8" width="17" height="5" rx="1.5" />
    <path d="M5 13v7.5h14V13M12 8v12.5M12 8c-2-4-5.5-3.5-5-.8.3.8 5 .8 5 .8zm0 0c2-4 5.5-3.5 5-.8-.3.8-5 .8-5 .8z" />
  </Svg>
)
export const HomeIcon = (p: P) => (
  <Svg strokeWidth={1.8} {...p}>
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
  </Svg>
)
export const GridIcon = (p: P) => (
  <Svg strokeWidth={1.8} {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="2.5" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="2.5" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="2.5" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="2.5" />
  </Svg>
)
export const ChartIcon = (p: P) => (
  <Svg strokeWidth={1.8} {...p}>
    <path d="M5 20v-7M12 20V5M19 20v-11" />
  </Svg>
)
export const PlusIcon = (p: P) => (
  <Svg strokeWidth={2.6} {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
export const BackIcon = (p: P) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
)
export const ShareIcon = (p: P) => (
  <Svg strokeWidth={2.2} {...p}>
    <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
    <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </Svg>
)
export const PencilIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </Svg>
)
export const CheckIcon = (p: P) => (
  <Svg strokeWidth={3.2} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
)
export const SunIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Svg>
)
export const MoonIcon = (p: P) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </Svg>
)
export const MonitorIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </Svg>
)
export const SettingsIcon = (p: P) => (
  <Svg strokeWidth={1.8} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Svg>
)
export const DownloadIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 4v11" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 20h14" />
  </Svg>
)
