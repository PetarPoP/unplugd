import { createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { InstallCard } from '../components/InstallApp'
import { LanguageSwitch, ThemeSwitch } from '../components/PrefSwitches'
import { BackButton, MonoLabel, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'

export const Route = createFileRoute('/settings')({ component: Settings })

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-[13px] text-sm not-last:border-b not-last:border-violet-soft">
      <span className="text-ink-soft">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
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
        {/* T05: wallet connection and address go here */}
        <div className="rounded-3xl bg-card px-[18px] py-1">
          <Row label={t.settings.wallet} value={t.settings.walletNotConnected} />
          <Row label={t.settings.network} value="Solana devnet" />
        </div>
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
