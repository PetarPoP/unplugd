import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode, Suspense, useEffect, useState } from 'react'
import { NicknameSheet } from '../components/Nickname'
import { InstallCard } from '../components/InstallApp'
import { LanguageSwitch, ThemeSwitch } from '../components/PrefSwitches'
import { WalletCard } from '../components/Wallet'
import { BackButton, MonoLabel, Screen } from '../components/ui'
import { isInAndroidApp } from '../lib/androidApp'
import { useMyName } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { currentDevice } from '../lib/session'

export const Route = createFileRoute('/settings')({ component: Settings })

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-[13px] text-sm not-last:border-b not-last:border-violet-soft">
      <span className="text-ink-soft">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}

/**
 * Staked challenges report for the wallet, so the phone must be linked to it
 * (T31). Free play needs no link (T40), so the app no longer opens the link
 * page by itself: this is the way there. Only inside the Android app.
 */
function LinkPhone() {
  const { t } = useI18n()
  const [device, setDevice] = useState<string | null>(null)
  useEffect(() => {
    if (isInAndroidApp()) void currentDevice().then(setDevice)
  }, [])
  if (!device) return null
  return (
    <Link
      to="/link-device"
      search={{ device, rejected: undefined, tracked: undefined }}
      className="flex flex-col gap-0.5 rounded-3xl bg-card px-[18px] py-3.5 text-sm"
    >
      <span className="font-semibold">{t.settings.linkPhone}</span>
      <span className="text-ink-soft">{t.settings.linkPhoneNote}</span>
    </Link>
  )
}

/** The nickname the crew sees (T43); hidden when the game database is unreachable. */
function Nickname() {
  const { t } = useI18n()
  const me = useMyName()
  if (!me) return null
  return (
    <section className="flex flex-col gap-2">
      <MonoLabel>{t.crew.nickname}</MonoLabel>
      <NicknameSheet
        current={me.name}
        trigger={(open) => (
          <button onClick={open} className="flex items-center justify-between rounded-3xl bg-card px-[18px] py-3.5 text-left">
            <span className="font-display text-xl font-bold">{me.name ?? '—'}</span>
            <span className="text-sm font-semibold text-violet">{t.crew.change}</span>
          </button>
        )}
      />
    </section>
  )
}

function Settings() {
  const { t } = useI18n()
  return (
    <Screen desktop="narrow" className="gap-5 px-5 pt-4 pb-10">
      <header className="flex items-center gap-3">
        <BackButton />
        <h1 className="m-0 font-display text-[28px] font-bold">{t.settings.title}</h1>
      </header>

      <Suspense fallback={null}>
        <Nickname />
      </Suspense>

      <section className="flex flex-col gap-2">
        <MonoLabel>{t.settings.language}</MonoLabel>
        <LanguageSwitch />
      </section>

      <section className="flex flex-col gap-2">
        <MonoLabel>{t.settings.theme}</MonoLabel>
        <ThemeSwitch />
      </section>

      <section className="flex flex-col gap-2">
        <MonoLabel>{t.settings.app}</MonoLabel>
        <InstallCard />
      </section>

      <section className="flex flex-col gap-2">
        <MonoLabel>{t.settings.wallet}</MonoLabel>
        <WalletCard />
        <LinkPhone />
      </section>

      <section className="flex flex-col gap-2">
        <MonoLabel>{t.settings.about}</MonoLabel>
        <div className="rounded-3xl bg-card px-[18px] py-1">
          <Row label={t.settings.version} value={__APP_VERSION__} />
        </div>
      </section>
    </Screen>
  )
}
