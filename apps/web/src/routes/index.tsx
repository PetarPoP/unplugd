import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { type ComponentType, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { FundWallet } from '../components/Faucet'
import { InstallButton } from '../components/InstallApp'
import { ConnectWallet } from '../components/Wallet'
import { LanguageSwitch } from '../components/PrefSwitches'
import { DownloadIcon, GiftIcon, LockIcon, PhoneOffIcon, PowerIcon, UsersIcon } from '../components/icons'
import { Screen } from '../components/ui'
import { type BalancesResult, shortAddress, useBalances, useWallet } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { pendingInvite } from '../lib/invite'
import { isAndroid, useInstallState } from '../lib/pwa'
import { missingFunds } from '../lib/solana/faucet'

export const Route = createFileRoute('/')({ component: Start })

// Onboarding: intro, install (Android only), wallet, test funds, then Home
// (or the invite that brought the user here). A returning user whose wallet
// is still connected skips straight ahead.
type Step = 'intro' | 'install' | 'wallet' | 'funds'

const stepsFor = (needsInstall: boolean): Step[] =>
  needsInstall ? ['intro', 'install', 'wallet', 'funds'] : ['intro', 'wallet', 'funds']

const heroSteps: { key: 'stake' | 'hold' | 'goOut'; Icon: ComponentType<{ size?: number }>; color: string }[] = [
  { key: 'stake', Icon: LockIcon, color: 'text-green' },
  { key: 'hold', Icon: PhoneOffIcon, color: 'text-green' },
  { key: 'goOut', Icon: UsersIcon, color: 'text-danger' },
]

const ctaClass =
  'flex min-h-[62px] w-full items-center justify-center rounded-full bg-lime font-display text-2xl font-extrabold text-on-accent'
const quietClass = 'flex min-h-11 w-full items-center justify-center rounded-full bg-card px-5 font-semibold text-ink'

function useFinish() {
  const navigate = useNavigate()
  return useCallback(() => {
    const code = pendingInvite()
    if (code) void navigate({ to: '/j/$code', params: { code }, replace: true })
    else void navigate({ to: '/home' })
  }, [navigate])
}

function Start() {
  const { ready, address } = useWallet()
  const installState = useInstallState()
  const finish = useFinish()
  const [step, setStep] = useState<Step>('intro')

  // A pending invite, or a wallet that is still connected from last time, skips onboarding.
  const checked = useRef(false)
  useEffect(() => {
    if (checked.current) return
    if (pendingInvite()) {
      checked.current = true
      finish()
    } else if (ready) {
      checked.current = true
      if (address) finish()
    }
  }, [ready, address, finish])

  const needsInstall = installState !== null && installState !== 'installed' && isAndroid()
  const steps = stepsFor(needsInstall)
  const next = useCallback(() => {
    setStep((current) => {
      const order = stepsFor(needsInstall)
      return order[order.indexOf(current) + 1] ?? 'funds'
    })
  }, [needsInstall])

  return (
    <Screen className="items-center px-6 pt-6 pb-8 text-center">
      <header className="flex w-full items-center justify-between">
        <Progress current={Math.max(0, steps.indexOf(step))} total={steps.length} />
        <LanguageSwitch compact />
      </header>
      {step === 'intro' && <Intro onNext={next} />}
      {step === 'install' && <InstallStep onNext={next} />}
      {step === 'wallet' && <WalletStep onConnected={next} />}
      {step === 'funds' && <FundsStep onDone={finish} />}
    </Screen>
  )
}

function Progress({ current, total }: { current: number; total: number }) {
  const { t } = useI18n()
  return (
    <div role="img" aria-label={t.start.step(current + 1, total)} className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-1.5 w-7 overflow-hidden rounded-full bg-track">
          {i <= current && <span className="grow-x block size-full rounded-full bg-lime" />}
        </span>
      ))}
    </div>
  )
}

/** One onboarding step: icon, title, text, content, and buttons at the bottom. */
function StepLayout({
  icon,
  title,
  body,
  children,
  actions,
}: {
  icon: ReactNode
  title: string
  body: string
  children?: ReactNode
  actions: ReactNode
}) {
  return (
    <>
      <main className="stagger flex w-full flex-1 flex-col items-center justify-center gap-4">
        <span className="status-icon flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">{icon}</span>
        <h1 className="m-0 font-display text-[34px] leading-tight font-extrabold">{title}</h1>
        {body && <p className="m-0 max-w-[320px] text-[15px] leading-normal text-ink-soft">{body}</p>}
        {children}
      </main>
      <div className="flex w-full flex-col items-center gap-3">{actions}</div>
    </>
  )
}

function Intro({ onNext }: { onNext: () => void }) {
  const { t } = useI18n()
  return (
    <>
      <main className="stagger flex flex-1 flex-col items-center justify-center gap-[22px]">
        <div className="flex flex-col items-center gap-0.5 rounded-[32px] bg-lime px-[34px] pt-[18px] pb-[22px] text-on-accent">
          <PowerIcon size={34} />
          <h1 className="m-0 font-display text-[72px] leading-[0.95] font-extrabold tracking-[-2px]">unplugd</h1>
        </div>
        <span className="font-mono text-xs font-bold tracking-[1px] whitespace-nowrap text-green">{t.start.tagline}</span>
        <p className="m-0 max-w-[300px] text-base leading-normal text-ink-soft">{t.start.intro}</p>
        <div className="stagger mt-1.5 flex gap-[22px]">
          {heroSteps.map(({ key, Icon, color }) => (
            <div key={key} className="flex w-[84px] flex-col items-center gap-2">
              <span className={`flex size-[52px] items-center justify-center rounded-full bg-card ${color}`}>
                <Icon size={24} />
              </span>
              <span className="font-display text-lg font-bold">{t.start.steps[key]}</span>
            </div>
          ))}
        </div>
      </main>
      <button type="button" onClick={onNext} className={ctaClass}>
        {t.start.cta}
      </button>
    </>
  )
}

function InstallStep({ onNext }: { onNext: () => void }) {
  const { t } = useI18n()
  const state = useInstallState()
  useEffect(() => {
    if (state === 'installed') onNext()
  }, [state, onNext])

  return (
    <StepLayout
      icon={<DownloadIcon size={28} />}
      title={t.start.installTitle}
      body={t.start.installBody}
      actions={
        <>
          <InstallButton className="min-h-[62px] w-full font-display text-2xl font-extrabold" />
          {state === 'manual' && <p className="m-0 text-sm text-ink-soft">{t.install.manual}</p>}
          <button type="button" onClick={onNext} className={quietClass}>
            {t.start.later}
          </button>
        </>
      }
    />
  )
}

function WalletStep({ onConnected }: { onConnected: () => void }) {
  const { t } = useI18n()
  const { address } = useWallet()
  useEffect(() => {
    if (address) onConnected()
  }, [address, onConnected])

  return (
    <StepLayout
      icon={<LockIcon size={28} />}
      title={t.start.walletTitle}
      body={t.start.walletBody}
      actions={<ConnectWallet className="w-full" />}
    />
  )
}

function FundsStep({ onDone }: { onDone: () => void }) {
  const { t } = useI18n()
  const { address } = useWallet()
  const balances = useBalances()
  const missing = balances.data ? missingFunds(balances.data) : null
  const funded = missing !== null && !missing.sol && !missing.usdc

  useEffect(() => {
    if (funded) onDone()
  }, [funded, onDone])

  return (
    <StepLayout
      icon={<GiftIcon size={28} />}
      title={t.start.fundsTitle}
      body={address ? t.wallet.connected(shortAddress(address)) : ''}
      actions={
        <button type="button" onClick={onDone} className={missing ? quietClass : ctaClass}>
          {missing ? t.start.later : t.start.next}
        </button>
      }
    >
      {address && missing && !funded ? (
        <div className="w-full text-left">
          <FundWallet address={address} balances={balances} />
        </div>
      ) : (
        <FundsStatus balances={balances} funded={funded} />
      )}
    </StepLayout>
  )
}

function FundsStatus({ balances, funded }: { balances: BalancesResult; funded: boolean }) {
  const { t } = useI18n()
  if (balances.error) {
    return (
      <>
        <p role="status" className="m-0 text-sm text-danger">
          {t.start.fundsFailed}
        </p>
        <button type="button" onClick={balances.refresh} className={quietClass}>
          {t.faucet.refresh}
        </button>
      </>
    )
  }
  return (
    <p role="status" className="m-0 text-sm text-ink-soft">
      {funded ? t.start.fundsReady : t.start.fundsChecking}
    </p>
  )
}
