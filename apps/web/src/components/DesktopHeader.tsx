import { ClientOnly, Link } from '@tanstack/react-router'
import { Component, type ReactNode, Suspense } from 'react'
import { useMyChallenge } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { useMediaQuery } from '../lib/useMediaQuery'
import { mainTabs } from './BottomNav'
import { LanguageSwitch, ThemeSwitch } from './PrefSwitches'
import { PowerIcon, SettingsIcon } from './icons'
import { BalancePill, IconLink, StreakPill } from './ui'

/** Streak and balance of the wallet's challenge; nothing without one, or below lg where the header is hidden. */
function ChallengePills() {
  // The header stays mounted on phones (only hidden), so skip loading the challenge there.
  if (!useMediaQuery('(min-width: 64rem)')) return null
  return <Pills />
}

function Pills() {
  const challenge = useMyChallenge()
  if (!challenge) return null
  return (
    <>
      <StreakPill days={challenge.streak} className="h-10" />
      {challenge.stake > 0n && <BalancePill amount={challenge.myBalance} className="h-10" />}
    </>
  )
}

/**
 * The header is on every screen, including those that work without a wallet
 * (Modes, Settings). If the challenge cannot be read, it leaves the pills
 * out instead of turning the whole screen into an error.
 */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    return this.state.failed ? null : this.props.children
  }
}

/** Top bar on wide screens (lg and up). Replaces the bottom navigation there. */
export function DesktopHeader() {
  const { t } = useI18n()
  return (
    <header className="top-bar hidden flex-wrap items-center justify-between gap-4 px-[clamp(16px,4vw,48px)] py-[18px] lg:flex">
      <Link to="/home" className="flex items-center gap-2.5 font-display text-[28px] font-extrabold text-ink">
        <span className="flex size-9 items-center justify-center rounded-full bg-lime text-on-accent">
          <PowerIcon size={18} />
        </span>
        unplugd
      </Link>
      <nav aria-label={t.nav.label} className="flex gap-1 rounded-3xl bg-card p-1.5">
        {mainTabs.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className="relative isolate flex min-h-11 items-center rounded-[18px] px-[18px] text-sm font-medium text-ink-soft"
            activeProps={{ className: '!text-on-accent font-semibold', 'aria-current': 'page' }}
          >
            {({ isActive }) => (
              <>
                {isActive && <span aria-hidden className="nav-pill absolute inset-0 -z-10 rounded-[18px] bg-lime" />}
                {t.nav[tab.label]}
              </>
            )}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        {/* Below xl there is no room; both switches are also in Settings. */}
        <div className="hidden gap-2 xl:flex">
          <LanguageSwitch compact />
          <ThemeSwitch compact />
        </div>
        <ClientOnly>
          <Quiet>
            <Suspense fallback={null}>
              <ChallengePills />
            </Suspense>
          </Quiet>
        </ClientOnly>
        <IconLink to="/settings" label={t.nav.settings}>
          <SettingsIcon size={20} />
        </IconLink>
      </div>
    </header>
  )
}
