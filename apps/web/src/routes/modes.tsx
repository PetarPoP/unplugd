import { Link, createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { LockIcon, PhoneOffBigIcon } from '../components/icons'
import { MonoLabel, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'

export const Route = createFileRoute('/modes')({ component: Modes })

const upcoming = [
  { n: 2, color: 'text-violet' },
  { n: 3, color: 'text-danger' },
]

function Modes() {
  const { t } = useI18n()
  return (
    <Screen className="gap-4 px-5 pt-5 pb-[104px]">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-display text-[34px] font-extrabold">{t.modes.title}</h1>
        <p className="m-0 text-[15px] text-muted">{t.modes.subtitle}</p>
      </header>

      <article className="flex flex-col gap-3.5 rounded-[28px] bg-lime p-5 text-on-accent">
        <div className="flex items-center justify-between">
          <span className="flex size-[52px] items-center justify-center rounded-full bg-white/70 text-[#4e7a0f]">
            <PhoneOffBigIcon size={26} />
          </span>
          <span className="rounded-full bg-on-accent/10 px-3 py-1.5 font-mono text-[11px] font-bold tracking-[1px]">
            {t.modes.active}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-display text-[40px] leading-none font-extrabold">SOT</h2>
          <p className="m-0 text-[15px] leading-normal">{t.modes.sotDescription}</p>
        </div>
        <Link
          to="/challenge/new"
          className="flex min-h-14 items-center justify-center rounded-full bg-white/70 font-display text-xl font-extrabold text-[#4e7a0f]"
        >
          {t.modes.playSot}
        </Link>
      </article>

      <MonoLabel className="mt-1.5">{t.modes.soon}</MonoLabel>
      {upcoming.map((m) => (
        <article key={m.n} className="flex items-center gap-3.5 rounded-3xl bg-card p-4">
          <span className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-violet-soft ${m.color}`}>
            <LockIcon size={22} />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="font-display text-[22px] font-bold">{t.modes.placeholderName(m.n)}</span>
            <span className="text-[13px] text-muted">{t.modes.placeholderRules}</span>
          </span>
        </article>
      ))}
      <BottomNav />
    </Screen>
  )
}
