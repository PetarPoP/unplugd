import { Link, createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { MonoLabel, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { type GameMode, gameModes } from '../lib/modes'

export const Route = createFileRoute('/modes')({ component: Modes })

function Modes() {
  const { t } = useI18n()
  const active = gameModes.filter((m) => m.status === 'active')
  const soon = gameModes.filter((m) => m.status === 'soon')
  return (
    <Screen desktop="wide" className="gap-4 px-5 pt-5 pb-[104px] lg:grid lg:grid-cols-2 lg:content-start lg:items-start">
      <header className="flex flex-col gap-1 lg:col-span-2">
        <h1 className="m-0 font-display text-[34px] font-extrabold">{t.modes.title}</h1>
        <p className="m-0 text-[15px] text-muted">{t.modes.subtitle}</p>
      </header>

      {active.map((m) => (
        <ActiveMode key={m.id} mode={m} />
      ))}

      {soon.length > 0 && <MonoLabel className="mt-1.5 lg:col-span-2">{t.modes.soon}</MonoLabel>}
      {soon.map((m) => (
        <SoonMode key={m.id} mode={m} />
      ))}
      <BottomNav />
    </Screen>
  )
}

function ActiveMode({ mode: { id, Icon, play } }: { mode: GameMode }) {
  const { t } = useI18n()
  const text = t.modes.items[id]
  return (
    <article className="flex flex-col gap-3.5 rounded-[28px] bg-lime p-5 text-on-accent">
      <div className="flex items-center justify-between">
        <span className="flex size-[52px] items-center justify-center rounded-full bg-white/70 text-[#4e7a0f]">
          <Icon size={26} />
        </span>
        <span className="rounded-full bg-on-accent/10 px-3 py-1.5 font-mono text-[11px] font-bold tracking-[1px]">
          {t.modes.active}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 font-display text-[40px] leading-none font-extrabold">{text.name}</h2>
        <p className="m-0 text-[15px] leading-normal">{text.description}</p>
      </div>
      {play && (
        <Link
          to={play}
          className="flex min-h-14 items-center justify-center rounded-full bg-white/70 font-display text-xl font-extrabold text-[#4e7a0f]"
        >
          {text.play}
        </Link>
      )}
    </article>
  )
}

function SoonMode({ mode: { id, Icon, tint } }: { mode: GameMode }) {
  const { t } = useI18n()
  const text = t.modes.items[id]
  return (
    <article className="flex items-center gap-3.5 rounded-3xl bg-card p-4">
      <span className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-violet-soft ${tint}`}>
        <Icon size={22} />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-display text-[22px] font-bold">{text.name}</span>
        <span className="text-[13px] text-muted">{text.description}</span>
      </span>
    </article>
  )
}
