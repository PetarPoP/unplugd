import { Link, createFileRoute } from '@tanstack/react-router'
import type { ComponentType } from 'react'
import { LockIcon, PhoneOffIcon, PowerIcon, UsersIcon } from '../components/icons'
import { Screen } from '../components/ui'

export const Route = createFileRoute('/')({ component: Start })

const steps: { label: string; Icon: ComponentType<{ size?: number }>; color: string }[] = [
  { label: 'Uloži', Icon: LockIcon, color: 'text-green' },
  { label: 'Izdrži', Icon: PhoneOffIcon, color: 'text-green' },
  { label: 'Izađi', Icon: UsersIcon, color: 'text-danger' },
]

function Start() {
  return (
    <Screen className="items-center px-6 pt-6 pb-8 text-center">
      <main className="flex flex-1 flex-col items-center justify-center gap-[22px]">
        <div className="flex flex-col items-center gap-0.5 rounded-[32px] bg-lime px-[34px] pt-[18px] pb-[22px] text-ink">
          <PowerIcon size={34} />
          <span className="font-display text-[72px] leading-[0.95] font-extrabold tracking-[-2px]">unplugd</span>
        </div>
        <span className="font-mono text-xs font-bold tracking-[1px] whitespace-nowrap text-green">
          ULOŽI · ODLOŽI MOBITEL · IZAĐI S EKIPOM
        </span>
        <p className="m-0 max-w-[300px] text-base leading-normal text-ink-soft">
          Postavi dnevni limit i uloži novac. Prekoračiš li ga, novac ide u pool za izlazak s ekipom.
        </p>
        <div className="mt-1.5 flex gap-[22px]">
          {steps.map(({ label, Icon, color }) => (
            <div key={label} className="flex w-[84px] flex-col items-center gap-2">
              <span className={`flex size-[52px] items-center justify-center rounded-full bg-card ${color}`}>
                <Icon size={24} />
              </span>
              <span className="font-display text-lg font-bold">{label}</span>
            </div>
          ))}
        </div>
      </main>
      <div className="flex w-full flex-col items-center gap-3.5">
        <Link
          to="/home"
          className="flex min-h-[62px] w-full items-center justify-center rounded-full bg-lime font-display text-2xl font-extrabold text-ink"
        >
          Kreni
        </Link>
        {/* T05: ovdje ide spajanje walleta */}
        <Link to="/home" className="text-sm font-medium text-ink-soft underline">
          Imam novčanik → poveži
        </Link>
      </div>
    </Screen>
  )
}
