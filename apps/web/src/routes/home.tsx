import { Link, createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { DesktopHeader } from '../components/DesktopHeader'
import { EmptyState } from '../components/EmptyState'
import { DuelInbox, StickerCount } from '../components/Duels'
import { GiftIcon, SettingsIcon } from '../components/icons'
import { Avatar, BalancePill, CountUsdc, DuelButton, IconLink, MonoLabel, Screen, StreakPill } from '../components/ui'
import { TodayPanel } from '../components/TodayPanel'
import { NicknameSheet } from '../components/Nickname'
import { ChallengeSwitcher, InviteButton } from '../components/Crew'
import { Suspense, useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { takeClaim } from '../lib/claimed'
import { useMyLeftToday } from '../lib/todayMinutes'
import { useNow } from '../lib/useNow'
import { tellAppAboutChallenges } from '../lib/androidApp'
import { refreshResources } from '../lib/solana/resource'
import { formatMinutes } from '../lib/format'
import { isStale, rankCrew } from '../lib/crewRank'
import { isFreePlay } from '../lib/challengeForm'
import { daysOverAtEnd, placesByOver } from '../lib/results'
import { useI18n } from '../lib/i18n'
import type { Messages } from '../lib/i18n/en'
import { type Challenge, type Player, useCrew, useMyChallenge, useMyChallenges, useMyName, usePool } from '../lib/data'

export const Route = createFileRoute('/home')({
  // Reads Solana data, which only exists in the browser (AGENTS.md §6.2).
  ssr: false,
  component: Home,
})

/** Before day 1 there is no current day, so nothing is used up yet. */
const hasStarted = (c: Challenge) => Date.now() / 1000 >= c.startsAt
const daysLeft = (c: Challenge) => (hasStarted(c) ? c.days - c.day : c.days)

function Home() {
  const { t, usdc } = useI18n()
  const challenge = useMyChallenge()
  // A refund just claimed in this tab: Home lost the challenge, so say where the money went.
  const claimed = useMemo(() => (challenge ? null : takeClaim()), [challenge])
  if (!challenge) return <EmptyState kind="challenge" note={claimed === null ? undefined : t.home.claimed(usdc(claimed))} />
  return (
    <>
      <Suspense fallback={null}>
        <ReportAll current={challenge} />
      </Suspense>
      <div className="lg:hidden">
        <HomeMobile challenge={challenge} />
      </div>
      <div className="hidden lg:block">
        <HomeDesktop challenge={challenge} />
      </div>
    </>
  )
}

/**
 * The phone must report every challenge the player is in, not only the one on
 * screen: tell the app about the running ones it does not track yet. Only while
 * a challenge can still be reported (the app drops finished ones, so those would bounce).
 */
function ReportAll({ current }: { current: Challenge }) {
  const challenges = useMyChallenges()
  const ids = useMemo(() => {
    const now = Date.now() / 1000
    const running = challenges.filter((c) => now < c.start + (c.days + 1) * c.daySeconds).map((c) => c.id)
    return current.reportable ? [current.inviteCode, ...running] : running
  }, [challenges, current])
  useEffect(() => tellAppAboutChallenges(ids), [ids])
  useLiveRefresh(current.stake === 0n)
  return <AskNickname />
}

// Per player: a reinstalled app is a new device key, so a new player to ask.
const askedKey = (player: string) => `unplugd-nickname-asked:${player}`

// Storage can be blocked (private mode); then the prompt just shows each time.
function readAsked(player: string): boolean {
  try {
    return localStorage.getItem(askedKey(player)) === '1'
  } catch {
    return false
  }
}

function markAsked(player: string) {
  try {
    localStorage.setItem(askedKey(player), '1')
  } catch {
    // Nothing to keep it in; asking again next time is fine.
  }
}

/**
 * A player without a nickname is asked once, on Home: the crew sees it instead
 * of an address (T43). Closing it is an answer too; Settings can still set one.
 * Home is client-only (`ssr: false`), so localStorage can be read while rendering.
 */
function AskNickname() {
  // The last answer the server gave: a failed reload (null) must not close an open prompt.
  const loaded = useMyName()
  const last = useRef(loaded)
  if (loaded) last.current = loaded
  const me = last.current
  // Read once per player, not per render: marking it below must not close the open prompt.
  const id = me?.id
  const asked = useMemo(() => id === undefined || readAsked(id), [id])
  const ask = !asked && me?.name === null
  useEffect(() => {
    if (ask && id) markAsked(id)
  }, [ask, id])
  if (!ask) return null
  return <NicknameSheet current={null} startOpen />
}

const LIVE_REFRESH_MS = 30_000

/**
 * The crew's minutes change while Home is open: load the game again every 30 s,
 * and when the page comes back. Only free games have live minutes (T43), so a
 * staked one does not hit the RPC for nothing.
 */
function useLiveRefresh(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshResources('game:', 'challenges:')
    }
    const id = setInterval(refresh, LIVE_REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled])
}

/** Free play takes new players until the last day ends; a stake only on day 1 (the program's rule). */
function joinOpen(challenge: Challenge, free: boolean) {
  const now = Date.now() / 1000
  return now < (free ? challenge.endsAt : challenge.startsAt + challenge.daySeconds)
}

/** The challenge's name (tap: switch challenges), its day, and the invite and settings buttons. */
function MobileHeader({ challenge, name, free }: { challenge: Challenge; name: string; free: boolean }) {
  const { t } = useI18n()
  const finished = Date.now() / 1000 >= challenge.endsAt
  const subtitle = finished ? t.crew.finished : hasStarted(challenge) ? t.home.dayOf(challenge.day, challenge.days) : t.crew.upcoming
  return (
    <header className="flex items-center justify-between gap-2">
      <ChallengeSwitcher code={challenge.inviteCode} name={name} subtitle={subtitle} />
      <div className="flex shrink-0 gap-2">
        <StreakPill days={challenge.streak} />
        {challenge.stake > 0n && <BalancePill amount={challenge.myBalance} />}
        <InviteButton code={challenge.inviteCode} name={name} open={joinOpen(challenge, free)} />
        <IconLink to="/settings" label={t.nav.settings}>
          <SettingsIcon size={20} />
        </IconLink>
      </div>
    </header>
  )
}

function HomeMobile({ challenge }: { challenge: Challenge }) {
  const pool = usePool()
  // The rules need a stake of at least one unit per day, so 0 means free play (T40).
  const free = isFreePlay(challenge.stake)
  const name = pool?.goalLabel ?? challenge.mode
  const finished = Date.now() / 1000 >= challenge.endsAt
  return (
    <Screen className="gap-[18px] px-5 pt-[18px] pb-[104px]">
      <MobileHeader challenge={challenge} name={name} free={free} />
      <DuelInbox challenge={challenge} />

      <section className="flex flex-col items-center gap-3 pt-1 pb-0.5 text-center">
        <TodayPanel challenge={challenge} size="mobile" />
        <HistoryDots challenge={challenge} />
      </section>

      {finished && <Results challenge={challenge} free={free} />}
      {finished && free && <PlayAgain code={challenge.inviteCode} name={name} />}
      {!finished && <TeamToday challenge={challenge} />}
      {/* Once finished, the results show the crew wallet already. */}
      {!finished && <PoolCard />}
      <BottomNav />
    </Screen>
  )
}

/**
 * A finished challenge (T46): who went over how often, what each one lost and
 * gets back, and the crew wallet those losses went into. Fewest days over first.
 */
function Results({ challenge, free }: { challenge: Challenge; free: boolean }) {
  const { t } = useI18n()
  const places = placesByOver(useCrew())
  // An unreported day counts as over, but the oracle can still report it until someone claims.
  const provisional = !free && places.some(({ player }) => player.unreportedDays > 0)
  return (
    <section aria-label={t.crew.results} className="flex flex-col rounded-3xl bg-card px-3.5 pt-3.5 pb-2">
      <h2 className="m-0 px-1 font-display text-[22px] font-bold">{t.crew.results}</h2>
      {provisional && <p className="m-0 px-1 text-[13px] text-ink-soft">{t.crew.provisional}</p>}
      <ol className="stagger m-0 mt-2 flex list-none flex-col p-0">
        {places.map(({ player, place }) => (
          <ResultRow key={player.id} player={player} rank={place} stake={free ? null : challenge.stake} />
        ))}
      </ol>
      {!free && <CrewWallet />}
    </section>
  )
}

function ResultRow({ player: p, rank, stake }: { player: Player; rank: number; stake: bigint | null }) {
  const { t, usdc } = useI18n()
  return (
    <li className={`flex items-center gap-3 px-1 py-2 ${p.isMe ? 'rounded-2xl bg-track' : ''}`}>
      <span className={`w-[18px] font-display text-lg font-bold ${rank === 1 ? 'text-amber' : 'text-muted'}`}>{rank}</span>
      <Avatar initial={p.initial} tone={p.tone} />
      <span className="flex flex-1 flex-col">
        <span className="text-[15px] font-semibold">{p.isMe ? t.common.you : p.name}</span>
        <span className="text-xs text-muted">{t.pool.daysOver(daysOverAtEnd(p))}</span>
      </span>
      {stake !== null && (
        <span className="flex flex-col items-end">
          <span className="font-display text-lg font-bold text-danger">{t.crew.lost(usdc(stake - p.getsBack))}</span>
          <span className="text-[11px] text-muted">{t.crew.getsBack(usdc(p.getsBack))}</span>
        </span>
      )}
    </li>
  )
}

/** Where the losses went: the crew's shared wallet, paid out by a majority vote on Pool. */
function CrewWallet() {
  const { t, usdc } = useI18n()
  const pool = usePool()
  if (!pool) return null
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-2xl bg-lime-soft p-3.5 text-ink">
      <span className="font-display text-xl font-bold">{t.crew.inWallet(usdc(pool.collected - pool.paidOut))}</span>
      <span className="text-[13px] text-ink-soft">{t.crew.walletNote}</span>
      <Link to="/pool" className="flex min-h-11 items-center justify-center rounded-full bg-lime font-display text-lg font-bold text-on-accent">
        {t.crew.decide}
      </Link>
    </div>
  )
}

/** A finished free challenge: the same crew straight into a new one. */
function PlayAgain({ code, name }: { code: string; name: string }) {
  const { t } = useI18n()
  return (
    <section className="flex flex-col gap-2 rounded-3xl bg-lime p-4 text-on-accent">
      <span className="text-[15px]">{t.crew.playAgainNote(name)}</span>
      <Link
        to="/challenge/new"
        search={{ crewFrom: code }}
        className="flex min-h-12 items-center justify-center rounded-full bg-on-accent font-display text-lg font-extrabold text-lime"
      >
        {t.crew.playAgain}
      </Link>
    </section>
  )
}

function HomeDesktop({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <DesktopHeader />
      <main className="stagger mx-auto flex w-full max-w-[1120px] flex-1 flex-wrap items-center gap-10 px-[clamp(16px,4vw,48px)] pt-8 pb-14">
        <section className="flex min-w-0 flex-[1_1_420px] flex-col items-center gap-[18px] text-center">
          <span className="font-mono text-[13px] font-bold tracking-[2px] text-muted">
            {hasStarted(challenge) ? `${t.home.dayOf(challenge.day, challenge.days)} · ${challenge.mode}` : challenge.mode}
          </span>
          <TodayPanel challenge={challenge} size="desktop" />
          <Link
            to="/challenge/new"
            className="mt-2 flex min-h-[58px] items-center justify-center rounded-full bg-lime px-[30px] font-display text-[22px] font-extrabold text-on-accent"
          >
            {t.home.newChallenge}
          </Link>
        </section>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <DuelInbox challenge={challenge} />
          {Date.now() / 1000 >= challenge.endsAt ? <Results challenge={challenge} free={isFreePlay(challenge.stake)} /> : <TeamToday challenge={challenge} />}
          {Date.now() / 1000 < challenge.endsAt && <PoolCard showIcon={false} />}
        </div>
      </main>
    </div>
  )
}

function HistoryDots({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  const lost = challenge.history.filter((d) => d === 'lost').length
  const won = challenge.history.filter((d) => d === 'won').length
  return (
    <div role="img" aria-label={t.home.history(lost, won, challenge.day, daysLeft(challenge))} className="mt-1 flex gap-[5px]">
      {challenge.history.map((d, i) => (
        <span
          key={i}
          style={{ '--i': i } as CSSProperties}
          className={`pop size-3 rounded-full ${
            d === 'lost' ? 'bg-peach' : d === 'won' ? 'bg-lime' : d === 'today' ? 'border-2 border-green' : 'bg-track'
          }`}
        />
      ))}
    </div>
  )
}

function minutesColor(p: Player, now: number) {
  if (p.leftTodayMin === null) return 'text-muted'
  // Minutes only grow, so over the limit stays true even when the number is old.
  if (p.leftTodayMin < 0) return 'text-danger'
  if (isStale(p, now)) return 'text-muted'
  if (p.leftTodayMin < 30) return 'text-amber'
  return 'text-green'
}

function TeamToday({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  // The chain does not know today's minutes; mine come from the Android app (T32).
  const now = useNow()
  const myLeft = useMyLeftToday(challenge, now)
  const crew = useCrew().map((p) => (p.isMe ? { ...p, leftTodayMin: myLeft } : p))
  const ranked = rankCrew(crew, now)
  return (
    <section aria-label={t.home.teamToday} className="flex flex-col rounded-3xl bg-card px-3.5 pt-3.5 pb-2 lg:rounded-[28px] lg:px-[18px] lg:pt-[18px]">
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="m-0 font-display text-[22px] font-bold lg:text-2xl">{t.home.teamToday}</h2>
        <MonoLabel className="tracking-[1px]">{t.home.daysLeft(daysLeft(challenge))}</MonoLabel>
      </div>
      <ol className="stagger m-0 flex list-none flex-col p-0">
        {ranked.map((p, i) => (
          <CrewRow key={p.id} player={p} rank={i + 1} now={now} stickers={isFreePlay(challenge.stake)} />
        ))}
      </ol>
    </section>
  )
}

/** "2 min left · 3 min ago": the status under a crew member's name. */
function statusLine(p: Player, now: number, t: Messages): string {
  const over = p.leftTodayMin !== null && p.leftTodayMin < 0
  const status = p.leftTodayMin === null ? t.home.noMinutesYet : over ? t.home.overLimit : t.home.leftTodayShort
  // How fresh someone else's minutes are (T43); mine are fresh from the app.
  return !p.isMe && p.liveAt ? `${status} · ${t.home.updatedAgo(Math.floor((now - p.liveAt) / 60))}` : status
}

/** `stickers`: duels exist only in free play (T44), so a staked challenge shows no counts. */
function CrewRow({ player: p, rank, now, stickers }: { player: Player; rank: number; now: number; stickers: boolean }) {
  const { t } = useI18n()
  const over = p.leftTodayMin !== null && p.leftTodayMin < 0
  return (
    <li className={`flex items-center gap-3 px-1 py-2 ${p.isMe ? 'rounded-2xl bg-track' : ''}`}>
      <span className={`w-[18px] font-display text-lg font-bold ${rank === 1 ? 'text-amber' : 'text-muted'}`}>{rank}</span>
      <Avatar initial={p.initial} tone={p.tone} />
      <span className="flex flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="text-[15px] font-semibold">{p.isMe ? t.common.you : p.name}</span>
          {stickers && <StickerCount count={p.stickers} />}
        </span>
        <span className={`text-xs ${over ? 'text-danger' : 'text-muted'}`}>{statusLine(p, now, t)}</span>
      </span>
      <span className={`font-display text-[22px] font-bold ${minutesColor(p, now)} ${p.isMe || !p.canDuel ? 'mr-14' : ''}`}>{formatMinutes(p.leftTodayMin)}</span>
      {!p.isMe && p.canDuel && <DuelButton player={p} />}
    </li>
  )
}

function PoolCard({ showIcon = true }: { showIcon?: boolean }) {
  const { t } = useI18n()
  const pool = usePool()
  // Free play (T40) has no money, so there is nothing to save up for.
  if (!pool || pool.address === '') return null
  return (
    <Link to="/pool" className="flex min-h-16 items-center gap-3.5 rounded-[22px] bg-lime-soft px-[18px] text-ink">
      {showIcon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-on-accent">
          <GiftIcon size={20} />
        </span>
      )}
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-xs font-semibold text-green">{t.home.poolSavingFor}</span>
        <span className="font-display text-xl font-bold">{pool.goalLabel}</span>
      </span>
      <span className="font-display text-xl font-bold">
        <CountUsdc amount={pool.collected} />
        <span className="text-[15px] text-muted"> USDC</span>
      </span>
    </Link>
  )
}
