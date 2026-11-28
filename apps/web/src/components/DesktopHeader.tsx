import { Link } from '@tanstack/react-router'
import { useI18n } from '../lib/i18n'
import { useMyChallenge } from '../lib/data'
import { mainTabs } from './BottomNav'
import { LanguageSwitch, ThemeSwitch } from './PrefSwitches'
import { PowerIcon, SettingsIcon } from './icons'
import { BalancePill, IconLink, StreakPill } from './ui'

/** Top bar on wide screens (lg and up). Replaces the bottom navigation there. */
export function DesktopHeader() {
  const { t } = useI18n()
  const challenge = useMyChallenge()
  return (
    <header className="hidden flex-wrap items-center justify-between gap-4 px-[clamp(16px,4vw,48px)] py-[18px] lg:flex">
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
            className="flex min-h-11 items-center rounded-[18px] px-[18px] text-sm font-medium text-ink-soft"
            activeProps={{ className: 'bg-lime !text-on-accent font-semibold', 'aria-current': 'page' }}
          >
            {t.nav[tab.label]}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-2">
        {/* Below xl there is no room; both switches are also in Settings. */}
        <div className="hidden gap-2 xl:flex">
          <LanguageSwitch compact />
          <ThemeSwitch compact />
        </div>
        {challenge && <StreakPill days={challenge.streak} className="h-10" />}
        {challenge && <BalancePill amount={challenge.myBalance} className="h-10" />}
        <IconLink to="/settings" label={t.nav.settings}>
          <SettingsIcon size={20} />
        </IconLink>
      </div>
    </header>
  )
}
