import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { type ComponentType, useEffect } from 'react'
import { InstallButton } from '../components/InstallApp'
import { ConnectWallet } from '../components/Wallet'
import { LanguageSwitch } from '../components/PrefSwitches'
import { LockIcon, PhoneOffIcon, PowerIcon, UsersIcon } from '../components/icons'
import { Screen } from '../components/ui'
import { shortAddress, useWallet } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { pendingInvite } from '../lib/invite'

export const Route = createFileRoute('/')({ component: Start })

const steps: { key: 'stake' | 'hold' | 'goOut'; Icon: ComponentType<{ size?: number }>; color: string }[] = [
  { key: 'stake', Icon: LockIcon, color: 'text-green' },
  { key: 'hold', Icon: PhoneOffIcon, color: 'text-green' },
  { key: 'goOut', Icon: UsersIcon, color: 'text-danger' },
]

function Start() {
  const { t } = useI18n()
  const { address } = useWallet()
  const navigate = useNavigate()

  // An invite opened before installing the app or connecting continues here.
  useEffect(() => {
    const code = pendingInvite()
    if (code) void navigate({ to: '/j/$code', params: { code }, replace: true })
  }, [navigate])

  return (
    <Screen className="items-center px-6 pt-6 pb-8 text-center">
      <div className="self-end">
        <LanguageSwitch compact />
      </div>
      <main className="stagger flex flex-1 flex-col items-center justify-center gap-[22px]">
        <div className="flex flex-col items-center gap-0.5 rounded-[32px] bg-lime px-[34px] pt-[18px] pb-[22px] text-on-accent">
          <PowerIcon size={34} />
          <span className="font-display text-[72px] leading-[0.95] font-extrabold tracking-[-2px]">unplugd</span>
        </div>
        <span className="font-mono text-xs font-bold tracking-[1px] whitespace-nowrap text-green">{t.start.tagline}</span>
        <p className="m-0 max-w-[300px] text-base leading-normal text-ink-soft">{t.start.intro}</p>
        <div className="stagger mt-1.5 flex gap-[22px]">
          {steps.map(({ key, Icon, color }) => (
            <div key={key} className="flex w-[84px] flex-col items-center gap-2">
              <span className={`flex size-[52px] items-center justify-center rounded-full bg-card ${color}`}>
                <Icon size={24} />
              </span>
              <span className="font-display text-lg font-bold">{t.start.steps[key]}</span>
            </div>
          ))}
        </div>
      </main>
      <div className="flex w-full flex-col items-center gap-3.5">
        <Link
          to="/home"
          className="flex min-h-[62px] w-full items-center justify-center rounded-full bg-lime font-display text-2xl font-extrabold text-on-accent"
        >
          {t.start.cta}
        </Link>
        <InstallButton quiet className="w-full" />
        {address ? (
          <span className="text-sm font-medium text-green">{t.wallet.connected(shortAddress(address))}</span>
        ) : (
          <ConnectWallet className="w-full" onConnected={() => void navigate({ to: '/home' })} />
        )}
      </div>
    </Screen>
  )
}
