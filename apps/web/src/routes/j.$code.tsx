import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { LoadingScreen } from '../components/EmptyState'
import { PowerIcon } from '../components/icons'
import { ConnectWallet } from '../components/Wallet'
import { Avatar, CountUsdc, MonoLabel, PrimaryCta, Screen } from '../components/ui'
import { formatMinutes } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { type Invite, useInvite, useJoinChallenge, useWallet } from '../lib/data'
import { errorText } from '../lib/errorText'
import { tellAppAboutChallenge } from '../lib/androidApp'
import { forgetInvite, rememberInvite } from '../lib/invite'

// Opening /j/<code> joins the crew's challenge with no extra clicks in the
// app: connect the wallet (on its own when there is one wallet), load the
// challenge, then send join_challenge. The wallet still asks the user to
// sign, because joining pays the stake.
export const Route = createFileRoute('/j/$code')({
  // Wallet and Solana code only run in the browser (AGENTS.md §6.2).
  ssr: false,
  component: JoinInvite,
})

function JoinInvite() {
  const { code } = Route.useParams()
  const { ready, address } = useWallet()
  useEffect(() => rememberInvite(code), [code])

  if (!ready) return <LoadingScreen />
  if (!address) return <WithoutWallet code={code} />
  return <InviteStep code={code} />
}

/** Free play (T38) needs no wallet: join straight away; a staked invite asks for one first. */
function WithoutWallet({ code }: { code: string }) {
  const invite = useInvite(code)
  return invite?.stake === 0n ? <InviteStep code={code} /> : <ConnectStep />
}

function StatusIcon() {
  return (
    <span className="status-icon flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">
      <PowerIcon size={30} />
    </span>
  )
}

/** Step 1: connect a wallet. With exactly one wallet, the prompt opens on its own. */
function ConnectStep() {
  const { t } = useI18n()
  const { wallets, connect } = useWallet()
  const tried = useRef(false)

  useEffect(() => {
    const [only] = wallets
    if (tried.current || wallets.length !== 1 || !only) return
    tried.current = true
    // If the user closes the prompt, the buttons below stay to try again.
    connect(only).catch(() => {})
  }, [wallets, connect])

  return (
    <Screen className="items-center justify-center gap-5 px-6 text-center">
      <StatusIcon />
      <MonoLabel className="text-green">{t.invite.invited}</MonoLabel>
      <h1 className="m-0 font-display text-[34px] font-extrabold">{t.invite.connectTitle}</h1>
      <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{t.invite.connectFirst}</p>
      <ConnectWallet className="w-full max-w-[320px]" />
    </Screen>
  )
}

/** Step 2: load the challenge behind the code. */
function InviteStep({ code }: { code: string }) {
  const invite = useInvite(code)
  if (!invite) return <InvalidInvite />
  return <JoinStep code={code} invite={invite} />
}

function InvalidInvite() {
  const { t } = useI18n()
  useEffect(forgetInvite, [])
  return (
    <Screen className="items-center justify-center gap-5 px-6 text-center">
      <StatusIcon />
      <h1 className="m-0 font-display text-[34px] font-extrabold">{t.invite.invalidTitle}</h1>
      <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{t.invite.invalidBody}</p>
      <Link
        to="/home"
        className="flex min-h-14 items-center justify-center rounded-full bg-lime px-8 font-display text-xl font-extrabold text-on-accent"
      >
        {t.notFound.home}
      </Link>
    </Screen>
  )
}

type JoinState = { pending: true } | { error: string }

/** Steps 3 and 4: join right away, then go home. */
function JoinStep({ code, invite }: { code: string; invite: Invite }) {
  const { t } = useI18n()
  const join = useJoinChallenge()
  const navigate = useNavigate()
  const [state, setState] = useState<JoinState>({ pending: true })

  const run = useCallback(async () => {
    setState({ pending: true })
    try {
      await join(code)
      forgetInvite()
      // The invite code is the challenge's address; inside the Android app this
      // starts its reporting and reopens the page.
      tellAppAboutChallenge(code)
      await navigate({ to: '/home' })
    } catch (e) {
      const reason = errorText(e, t)
      setState({ error: reason })
    }
  }, [join, code, navigate, t])

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void run()
  }, [run])

  const pending = 'pending' in state
  return (
    <Screen desktop="narrow">
      <div className="stagger flex flex-col gap-4 px-5 pt-10 pb-[130px] lg:px-0 lg:pb-6">
        <header className="flex flex-col items-center gap-2 text-center">
          <MonoLabel className="text-green">{t.invite.invited}</MonoLabel>
          <h1 className="m-0 font-display text-[34px] leading-tight font-extrabold">{t.invite.title(invite.poolName)}</h1>
          {invite.goalLabel && <p className="m-0 text-[15px] text-ink-soft">{invite.goalLabel}</p>}
        </header>
        <InviteTerms invite={invite} />
        <Members invite={invite} />
      </div>
      <PrimaryCta
        onClick={() => void run()}
        disabled={pending}
        note={pending ? t.invite.joining : t.invite.failed(state.error)}
      >
        {pending ? t.invite.joining : t.invite.retry}
      </PrimaryCta>
    </Screen>
  )
}

function InviteTerms({ invite }: { invite: Invite }) {
  const { t } = useI18n()
  const tiles = [
    { label: t.invite.dailyLimit, value: formatMinutes(invite.dailyLimitMin) },
    {
      label: t.invite.stake,
      value:
        invite.stake === 0n ? (
          t.newChallenge.free
        ) : (
          <>
            <CountUsdc amount={invite.stake} /> <span className="text-sm text-muted">USDC</span>
          </>
        ),
    },
    { label: t.invite.duration, value: `${invite.days} ${t.common.days(invite.days)}` },
  ]
  return (
    <section className="stagger grid grid-cols-3 gap-2.5">
      {tiles.map((tile) => (
        <div key={tile.label} className="flex flex-col gap-1 rounded-[22px] bg-card p-4">
          <span className="text-xs text-muted">{tile.label}</span>
          <span className="font-display text-2xl font-bold">{tile.value}</span>
        </div>
      ))}
    </section>
  )
}

function Members({ invite }: { invite: Invite }) {
  const { t } = useI18n()
  if (invite.members.length === 0) return null
  return (
    <section className="flex flex-col items-center gap-2.5 rounded-3xl bg-card p-4">
      <div className="flex">
        {invite.members.map((p, i) => (
          <Avatar
            key={p.id}
            initial={p.initial}
            tone={p.tone}
            size={44}
            className={`pop border-4 border-card ${i > 0 ? '-ml-3' : ''}`}
          />
        ))}
      </div>
      <span className="text-sm text-ink-soft">{t.invite.members(invite.members.length)}</span>
    </section>
  )
}
