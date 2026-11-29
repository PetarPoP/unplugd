// The wiki race (T47): get ready, count down together, race through Wikipedia
// by links only, then compare both paths. The server checks every click.
import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { BookIcon } from '../components/icons'
import { BackButton, MonoLabel, PrimaryCta, Screen } from '../components/ui'
import { WikiArticle } from '../components/WikiArticle'
import type { GameResult, WikiScore } from '../lib/games/types'
import { clicksOf, SETTLE_SLACK_S } from '../lib/games/wiki'
import { followLink, loadCurrentArticle, loadRace, reportHidden, sayReady, type Article, type WikiRaceView } from '../lib/games/wikiClient'
import { useI18n } from '../lib/i18n'
import type { Messages } from '../lib/i18n/en'
import { shortAddress } from '../lib/solana/wallet'

export const Route = createFileRoute('/race/$duelId')({
  // Reads the game database with the phone's session, which only exists in the browser.
  ssr: false,
  component: RacePage,
})

const POLL_MS = 2000

function raceErrorText(t: Messages, error: unknown): string {
  const code = error instanceof Error ? error.message : ''
  const known = t.wiki.errors as Record<string, string>
  return Object.hasOwn(known, code) ? known[code]! : t.wiki.errors.unknown
}

/** Nothing can change any more: decided, declined, or loaded once the day was over and the decision's wait passed (that load decides it). */
const settled = (view: WikiRaceView | null) =>
  view !== null && (view.result !== null || view.status === 'declined' || view.now >= view.deadline + SETTLE_SLACK_S)

/** The race, loaded again every few seconds while the page is visible, until nothing can change. */
function useRace(duelId: string) {
  const [view, setView] = useState<WikiRaceView | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Seconds to add to the phone's clock to get the server's.
  const [offset, setOffset] = useState(0)
  const { t } = useI18n()

  const refresh = useCallback(async () => {
    try {
      const next = await loadRace(duelId)
      setOffset(next.now - Date.now() / 1000)
      setView(next)
      setError(null)
    } catch (e) {
      setError(raceErrorText(t, e))
    }
  }, [duelId, t])

  const done = settled(view)
  useEffect(() => {
    if (done) return
    void refresh()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [refresh, done])

  return { view, error, offset, refresh }
}

/**
 * The server's time in whole seconds. Not `useNow`: that ticks on the phone's
 * second boundaries, and the countdown must turn over with the server's.
 */
function useServerNow(offset: number): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000 + offset))
  useEffect(() => {
    const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000 + offset)), 250)
    return () => clearInterval(timer)
  }, [offset])
  return now
}

function RacePage() {
  const { duelId } = Route.useParams()
  const { t } = useI18n()
  const { view, error, offset, refresh } = useRace(duelId)
  const now = useServerNow(offset)

  return (
    <Screen desktop="narrow">
      <div className="flex flex-col gap-4 px-5 pt-4 pb-[110px] lg:px-0 lg:pb-6">
        <div className="flex items-center gap-3">
          <BackButton />
          <MonoLabel className="flex items-center gap-1.5">
            <BookIcon size={14} />
            {t.wiki.title}
          </MonoLabel>
        </div>
        {view ? <Stage view={view} now={now} refresh={refresh} /> : error && <p role="alert" className="m-0 text-[15px] text-danger">{error}</p>}
      </div>
    </Screen>
  )
}

function Stage({ view, now, refresh }: { view: WikiRaceView; now: number; refresh: () => Promise<void> }) {
  const { t } = useI18n()
  const name = view.opponent.name ?? shortAddress(view.opponent.id)
  if (view.result) return <Result view={view} result={view.result} name={name} />
  if (view.status === 'declined') return <Notice text={t.wiki.declined} />
  if (now >= view.deadline) return <Notice text={view.startAt === null ? t.wiki.expired : t.wiki.waitingResult} />
  if (view.startAt === null) return <Lobby view={view} name={name} refresh={refresh} />
  if (now < view.startAt) return <Countdown view={view} seconds={view.startAt - now} />
  if (view.me.finishedAt !== null) return <Notice text={`${t.wiki.arrived} ${t.wiki.waitingResult}`} />
  return <Running view={view} now={now} name={name} refresh={refresh} />
}

function Notice({ text }: { text: string }) {
  return <p className="m-0 rounded-3xl bg-card p-5 text-center text-[16px] font-semibold">{text}</p>
}

function Endpoints({ view }: { view: WikiRaceView }) {
  const { t } = useI18n()
  return (
    <div className="grid grid-cols-2 gap-2">
      {(
        [
          [t.wiki.from, view.start, 'bg-card text-ink'],
          [t.wiki.to, view.target, 'bg-lime text-on-accent'],
        ] as const
      ).map(([label, title, tone]) => (
        <div key={label} className={`flex flex-col gap-1 rounded-3xl p-4 ${tone}`}>
          <span className="font-mono text-[11px] font-bold tracking-[1px] opacity-70">{label}</span>
          <span className="font-display text-[24px] leading-tight font-extrabold">{title}</span>
        </div>
      ))}
    </div>
  )
}

function Lobby({ view, name, refresh }: { view: WikiRaceView; name: string; refresh: () => Promise<void> }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function ready() {
    setBusy(true)
    setError(null)
    try {
      await sayReady(view.duelId)
      await refresh()
    } catch (e) {
      setError(raceErrorText(t, e))
    } finally {
      setBusy(false)
    }
  }

  const accepted = view.status === 'accepted'
  const waiting = !accepted
    ? t.wiki.waitingAccept({ name })
    : view.me.ready
      ? t.wiki.waitingFor({ name })
      : view.them.ready
        ? t.wiki.themReady({ name })
        : undefined
  return (
    <>
      <Endpoints view={view} />
      <p className="m-0 text-[15px] text-ink-soft">
        {t.wiki.readyBody}
        {view.lengthS !== null && ` ${t.wiki.lasts(view.lengthS / 60)}`}
      </p>
      <PrimaryCta tone="lavender" onClick={() => void ready()} disabled={busy || view.me.ready || !accepted} note={error ?? waiting}>
        {t.wiki.ready}
      </PrimaryCta>
    </>
  )
}

function Countdown({ view, seconds }: { view: WikiRaceView; seconds: number }) {
  const { t } = useI18n()
  return (
    <>
      <Endpoints view={view} />
      <div className="flex flex-col items-center gap-1 py-6" role="timer" aria-live="assertive">
        <span key={seconds} className="pop font-display text-[120px] leading-none font-extrabold">
          {seconds}
        </span>
        <span className="font-mono text-[12px] font-bold tracking-[1px] text-muted">{t.wiki.startsIn(seconds)}</span>
      </div>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <span className="flex flex-col">
      <span className="font-mono text-[10px] font-bold tracking-[1px] opacity-70">{label}</span>
      <span className="font-display text-[22px] leading-none font-extrabold tabular-nums">{value}</span>
    </span>
  )
}

/** While racing: the target and the clock stay on top, the article below. */
function Running({ view, now, name, refresh }: { view: WikiRaceView; now: number; name: string; refresh: () => Promise<void> }) {
  const { t } = useI18n()
  const [article, setArticle] = useState<Article | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const duelId = view.duelId

  const reload = useCallback(async () => {
    try {
      setArticle(await loadCurrentArticle(duelId))
    } catch (e) {
      setError(raceErrorText(t, e))
    }
  }, [duelId, t])

  useEffect(() => {
    void reload()
  }, [reload])

  // Leaving the page during the race is counted and shown next to the result.
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'hidden') void reportHidden(duelId).catch(() => {})
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [duelId])

  async function follow(link: string) {
    if (!article) return
    setBusy(true)
    setError(null)
    try {
      setArticle(await followLink(duelId, article.title, link))
    } catch (e) {
      setError(raceErrorText(t, e))
      // The server's path wins: a second tab or a lost answer moved the player.
      if (e instanceof Error && e.message === 'out-of-step') await reload()
    } finally {
      setBusy(false)
      await refresh()
    }
  }

  return (
    <>
      <div className="sticky top-0 z-10 -mx-5 flex items-center gap-4 bg-lime px-5 py-3 text-on-accent lg:mx-0 lg:rounded-3xl">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-mono text-[10px] font-bold tracking-[1px] opacity-70">{t.wiki.to}</span>
          <span className="truncate font-display text-[20px] leading-tight font-extrabold">{view.target}</span>
        </span>
        <Stat label={t.wiki.time} value={t.wiki.seconds(Math.max(0, now - view.startAt!))} />
        {view.lengthS !== null && <Stat label={t.wiki.left} value={t.wiki.seconds(Math.max(0, view.deadline - now))} />}
        <Stat label={t.wiki.clicks} value={clicksOf(view.me)} />
      </div>
      <p className="m-0 text-[13px] text-ink-soft" aria-label={t.wiki.yourPath}>
        {view.me.path.join(' → ')}
      </p>
      <p className="m-0 font-mono text-[11px] font-bold tracking-[1px] text-muted">
        {view.them.finished ? t.wiki.themDone({ name }) : t.wiki.them({ name }, t.wiki.clickCount(view.them.clicks))}
      </p>
      {error && (
        <p role="alert" className="m-0 text-[14px] font-semibold text-danger">
          {error}
        </p>
      )}
      {article ? <WikiArticle article={article} lang={view.lang} busy={busy} onLink={(link) => void follow(link)} /> : <p className="m-0 text-muted">{t.wiki.loading}</p>}
    </>
  )
}

function PathCard({ label, score, highlight }: { label: string; score: WikiScore; highlight: boolean }) {
  const { t } = useI18n()
  return (
    <section className={`flex flex-col gap-2 rounded-3xl p-4 ${highlight ? 'bg-lime text-on-accent' : 'bg-card'}`}>
      <span className="font-mono text-[11px] font-bold tracking-[1px] opacity-70">{label}</span>
      <span className="font-display text-[26px] leading-none font-extrabold">
        {score.seconds === null ? t.wiki.notThere : t.wiki.seconds(score.seconds)}
      </span>
      <span className="text-xs opacity-80">
        {t.wiki.clickCount(clicksOf(score))}
        {score.hidden > 0 && ` · ${t.wiki.hidden(score.hidden)}`}
      </span>
      <ol className="m-0 flex list-decimal flex-col gap-0.5 ps-5 text-[13px]">
        {score.path.map((title, i) => (
          <li key={`${i}-${title}`} className="pop" style={{ '--i': i } as CSSProperties}>
            {title}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Result({ view, result, name }: { view: WikiRaceView; result: GameResult; name: string }) {
  const { t } = useI18n()
  if (result.game !== 'wiki') return null
  const mine = view.side
  const theirs = mine === 'from' ? 'to' : 'from'
  const headline = result.winner === 'draw' ? t.duel.draw({ name }) : result.winner === mine ? t.duel.won({ name }) : t.duel.lost({ name })
  return (
    <>
      <h1 className="status-icon m-0 rounded-3xl bg-lavender p-5 text-center font-display text-[28px] leading-tight font-extrabold text-on-accent">{headline}</h1>
      <Endpoints view={view} />
      <div className="grid grid-cols-2 gap-2">
        <PathCard label={t.wiki.yourPath} score={result[mine]} highlight={result.winner === mine} />
        <PathCard label={t.wiki.pathOf({ name })} score={result[theirs]} highlight={result.winner === theirs} />
      </div>
    </>
  )
}
