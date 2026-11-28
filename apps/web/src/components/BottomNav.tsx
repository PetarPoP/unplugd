import { Link } from '@tanstack/react-router'
import type { ComponentType } from 'react'
import { useI18n } from '../lib/i18n'
import type { Messages } from '../lib/i18n/en'
import { ChartIcon, GridIcon, HomeIcon, PlusIcon, UsersIcon } from './icons'

type NavKey = keyof Pick<Messages['nav'], 'home' | 'modes' | 'pool' | 'stats'>
type Tab = { to: '/home' | '/modes' | '/pool' | '/stats'; label: NavKey; Icon: ComponentType<{ size?: number }> }

export const mainTabs: Tab[] = [
  { to: '/home', label: 'home', Icon: HomeIcon },
  { to: '/modes', label: 'modes', Icon: GridIcon },
  { to: '/pool', label: 'pool', Icon: UsersIcon },
  { to: '/stats', label: 'stats', Icon: ChartIcon },
]

function TabLink({ to, label, Icon }: Tab) {
  const { t } = useI18n()
  return (
    <Link
      to={to}
      className="relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-[3px] text-[11px] font-medium text-muted"
      activeProps={{ className: 'text-green font-semibold', 'aria-current': 'page' }}
    >
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden className="nav-indicator absolute -top-1.5 h-1 w-6 rounded-full bg-green" />}
          <Icon size={24} />
          {t.nav[label]}
        </>
      )}
    </Link>
  )
}

export function BottomNav() {
  const { t } = useI18n()
  return (
    <nav
      aria-label={t.nav.label}
      className="nav-bar fixed bottom-3.5 left-1/2 z-10 flex h-[72px] lg:hidden w-[calc(min(100vw,430px)-24px)] -translate-x-1/2 items-center justify-around rounded-[26px] bg-card px-1.5 shadow-nav"
    >
      {mainTabs.slice(0, 2).map((tab) => (
        <TabLink {...tab} key={tab.to} />
      ))}
      <Link
        to="/challenge/new"
        aria-label={t.nav.newChallenge}
        className="flex size-[54px] items-center justify-center rounded-full bg-lime text-on-accent"
      >
        <PlusIcon size={26} />
      </Link>
      {mainTabs.slice(2).map((tab) => (
        <TabLink {...tab} key={tab.to} />
      ))}
    </nav>
  )
}
