import { Link } from '@tanstack/react-router'
import { useI18n } from '../lib/i18n'
import { BottomNav } from './BottomNav'
import { PowerIcon, SettingsIcon } from './icons'
import { IconLink, Screen } from './ui'
import { ConnectWallet } from './Wallet'
import { useWallet } from '../lib/data'

/** Shown when the connected wallet has no challenge or no pool yet. */
export function EmptyState({ kind, note }: { kind: 'challenge' | 'pool'; /** A short good news line above, e.g. a refund that just arrived. */ note?: string }) {
  const { t } = useI18n()
  const { ready, address } = useWallet()
  return (
    <Screen desktop="narrow" className="relative items-center justify-center gap-4 px-6 pb-[104px] text-center lg:pt-24">
      {/* Home's gear only shows with a challenge, so Settings (and the wallet) must be reachable here too. */}
      <div className="absolute top-4 right-5 lg:hidden">
        <IconLink to="/settings" label={t.nav.settings}>
          <SettingsIcon size={20} />
        </IconLink>
      </div>
      {note && (
        <p role="status" className="m-0 rounded-full bg-lime-soft px-4 py-2 text-sm font-semibold text-green">
          {note}
        </p>
      )}
      <span className="status-icon flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">
        <PowerIcon size={30} />
      </span>
      <h1 className="m-0 font-display text-[30px] font-extrabold">{t.empty[kind]}</h1>
      <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{kind === 'pool' ? t.empty.poolBody : t.empty.challengeBody}</p>
      {ready && !address && <ConnectWallet className="w-full max-w-[320px]" />}
      <Link
        to="/challenge/new"
        className="flex min-h-14 items-center justify-center rounded-full bg-lime px-8 font-display text-xl font-extrabold text-on-accent"
      >
        {t.empty.start}
      </Link>
      <BottomNav />
    </Screen>
  )
}

/** Shown while a screen's data loads (the router's pending screen). */
export function LoadingScreen() {
  const { t } = useI18n()
  return (
    <Screen className="items-center justify-center">
      <span role="status" className="flex items-center gap-3 font-mono text-xs font-bold tracking-[1.5px] text-muted uppercase">
        <span className="size-5 animate-spin rounded-full border-2 border-track border-t-green" />
        {t.loading}
      </span>
    </Screen>
  )
}
