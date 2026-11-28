import { Link } from '@tanstack/react-router'
import type { ComponentType } from 'react'
import { ChartIcon, GridIcon, HomeIcon, PlusIcon, UsersIcon } from './icons'

type Tab = { to: '/home' | '/modovi' | '/pool' | '/statistika'; label: string; Icon: ComponentType<{ size?: number }> }

const left: Tab[] = [
  { to: '/home', label: 'Početna', Icon: HomeIcon },
  { to: '/modovi', label: 'Modovi', Icon: GridIcon },
]
const right: Tab[] = [
  { to: '/pool', label: 'Pool', Icon: UsersIcon },
  { to: '/statistika', label: 'Statistika', Icon: ChartIcon },
]

function TabLink({ to, label, Icon }: Tab) {
  return (
    <Link
      to={to}
      className="flex min-h-12 min-w-14 flex-col items-center justify-center gap-[3px] text-[11px] font-medium text-muted"
      activeProps={{ className: 'text-green font-semibold', 'aria-current': 'page' }}
    >
      <Icon size={24} />
      {label}
    </Link>
  )
}

export function BottomNav() {
  return (
    <nav
      aria-label="Glavna navigacija"
      className="fixed bottom-3.5 left-1/2 z-10 flex h-[72px] w-[calc(min(100vw,430px)-24px)] -translate-x-1/2 items-center justify-around rounded-[26px] bg-card px-1.5 shadow-nav"
    >
      {left.map((t) => (
        <TabLink key={t.to} {...t} />
      ))}
      <Link
        to="/izazov/novi"
        aria-label="Novi izazov"
        className="flex size-[54px] items-center justify-center rounded-full bg-lime text-ink"
      >
        <PlusIcon size={26} />
      </Link>
      {right.map((t) => (
        <TabLink key={t.to} {...t} />
      ))}
    </nav>
  )
}
