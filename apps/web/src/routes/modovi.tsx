import { Link, createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { LockIcon, PhoneOffBigIcon } from '../components/icons'
import { MonoLabel, Screen } from '../components/ui'

export const Route = createFileRoute('/modovi')({ component: Modes })

const upcoming = [
  { name: '[NAZIV MODA 2]', rules: '[Kratki opis pravila]', color: 'text-violet' },
  { name: '[NAZIV MODA 3]', rules: '[Kratki opis pravila]', color: 'text-danger' },
]

function Modes() {
  return (
    <Screen className="gap-4 px-5 pt-5 pb-[104px]">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-display text-[34px] font-extrabold">Gamemodovi</h1>
        <p className="m-0 text-[15px] text-muted">Odaberi kako ćeš se izazvati.</p>
      </header>

      <article className="flex flex-col gap-3.5 rounded-[28px] bg-lime p-5 text-ink">
        <div className="flex items-center justify-between">
          <span className="flex size-[52px] items-center justify-center rounded-full bg-canvas text-green">
            <PhoneOffBigIcon size={26} />
          </span>
          <span className="rounded-full bg-ink/10 px-3 py-1.5 font-mono text-[11px] font-bold tracking-[1px]">AKTIVAN</span>
        </div>
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-display text-[40px] leading-none font-extrabold">SOT</h2>
          <p className="m-0 text-[15px] leading-normal">
            Dnevni limit na mobitelu i ulog. Svaki dan preko limita, dio uloga ide u pool. Solo ili s ekipom.
          </p>
        </div>
        <Link
          to="/izazov/novi"
          className="flex min-h-14 items-center justify-center rounded-full bg-canvas font-display text-xl font-extrabold text-green"
        >
          Igraj SOT
        </Link>
      </article>

      <MonoLabel className="mt-1.5">USKORO</MonoLabel>
      {upcoming.map((m) => (
        <article key={m.name} className="flex items-center gap-3.5 rounded-3xl bg-card p-4">
          <span className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-violet-soft ${m.color}`}>
            <LockIcon size={22} />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="font-display text-[22px] font-bold">{m.name}</span>
            <span className="text-[13px] text-muted">{m.rules}</span>
          </span>
        </article>
      ))}
      <BottomNav />
    </Screen>
  )
}
