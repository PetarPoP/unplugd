// Wiki race (T47): the rules, as pure functions over plain data, so the server
// (which checks every click) and the tests share them. Both players get the
// same start and target article; each click must follow a link that really is
// on the article they are on. First to the target wins; tie: fewer clicks.
import type { GameResult, Side, WikiLang, WikiScore } from './types'

export const WIKI_LANGS: readonly WikiLang[] = ['en', 'hr']
export const isWikiLang = (v: unknown): v is WikiLang => typeof v === 'string' && (WIKI_LANGS as readonly string[]).includes(v)

/** Seconds between both players being ready and the race starting, so both screens count down together. */
export const COUNTDOWN_S = 5

/** How long the sender can make a race, in minutes. A race longer than 10 minutes is not a race any more. */
export const WIKI_LENGTHS_MIN = [3, 5, 10] as const
export type WikiLengthMin = (typeof WIKI_LENGTHS_MIN)[number]
export const DEFAULT_WIKI_LENGTH_MIN: WikiLengthMin = 5
export const isWikiLength = (v: unknown): v is WikiLengthMin => (WIKI_LENGTHS_MIN as readonly unknown[]).includes(v)

/**
 * A title as Wikipedia compares it: underscores are spaces, no #section, and
 * the first letter is upper case (en and hr ignore its case).
 */
export function normalizeTitle(raw: string): string {
  const title = raw.split('#')[0]!.replaceAll('_', ' ').replace(/\s+/g, ' ').trim()
  return title.charAt(0).toUpperCase() + title.slice(1)
}

/**
 * What the viewer drops before it shows an article: edit links, footnotes and
 * reference lists, navigation boxes, notices, images and their captions. The
 * server leaves their links out of the article's links too, so a click is only
 * taken on a link the player could see.
 */
export const WIKI_FURNITURE_CLASSES = [
  'mw-editsection',
  'reference',
  'reflist',
  'mw-references-wrap',
  'navbox',
  'navbox-styles',
  'metadata',
  'ambox',
  'sistersitebox',
  'noprint',
  'mw-empty-elt',
  'thumb',
  'gallery',
  'infobox-image',
  'switcher-container',
  'sidebar',
] as const
/**
 * Elements the viewer's sanitizer removes with everything in them: DOMPurify
 * keeps the content of a removed element except for these (its default
 * FORBID_CONTENTS, the ones Wikipedia's HTML has).
 */
export const WIKI_HIDDEN_TAGS = ['audio', 'video', 'math', 'svg', 'style', 'script', 'iframe', 'noscript', 'template', 'thead', 'title'] as const

/** The article a `/wiki/Title` link points to, or null for any other link. */
export function linkTarget(href: string | null | undefined): string | null {
  if (!href?.startsWith('/wiki/')) return null
  try {
    return normalizeTitle(decodeURIComponent(href.slice('/wiki/'.length)))
  } catch {
    return null
  }
}

export interface Race {
  lang: WikiLang
  start: string
  target: string
  /** Unix seconds the race starts; null until both players are ready. */
  startAt: number | null
  /**
   * Unix seconds after which nobody can click any more: the end of the duel's
   * day until the start, then the start plus `lengthS` (never past the day).
   */
  deadline: number
  /** How long the race runs once it starts; null for a race that runs to the end of the day (before T53). */
  lengthS: number | null
}

/** The deadline once the race starts at `startAt`. */
export const deadlineAtStart = (race: Pick<Race, 'deadline' | 'lengthS'>, startAt: number) =>
  race.lengthS === null ? race.deadline : Math.min(race.deadline, startAt + race.lengthS)

export interface Runner {
  /** Articles visited, start first. */
  path: string[]
  /** Unix seconds they reached the target; null before. */
  finishedAt: number | null
  hidden: number
}

export const newRunner = (race: Race): Runner => ({ path: [race.start], finishedAt: null, hidden: 0 })

export type ClickError = 'not-started' | 'over' | 'finished' | 'out-of-step' | 'not-a-link'

export interface Click {
  /** The article the player clicked on; must be where they are now. */
  from: string
  /** The link they clicked, as it appears on `from`. */
  link: string
}

/** Whether the player may click at all from `from` now; needs no article, so the server checks it first. */
export function stepProblem(race: Race, runner: Runner, from: string, now: number): ClickError | null {
  if (race.startAt === null || now < race.startAt) return 'not-started'
  if (now >= race.deadline) return 'over'
  if (runner.finishedAt !== null) return 'finished'
  // A click from anywhere but the last article is a replay or a second tab.
  return normalizeTitle(from) !== runner.path.at(-1) ? 'out-of-step' : null
}

/** Whether a click may be taken, before the linked article is fetched. Null when it may. */
export function clickProblem(race: Race, runner: Runner, click: Click, linksOnFrom: ReadonlySet<string>, now: number): ClickError | null {
  return stepProblem(race, runner, click.from, now) ?? (linksOnFrom.has(normalizeTitle(click.link)) ? null : 'not-a-link')
}

/** The runner after a click that passed `clickProblem`; `arrived` is the article's title after redirects. */
export function applyClick(race: Race, runner: Runner, arrived: string, now: number): Runner {
  const title = normalizeTitle(arrived)
  return { ...runner, path: [...runner.path, title], finishedAt: title === normalizeTitle(race.target) ? now : runner.finishedAt }
}

/** Clicks taken: the path without the start. */
export const clicksOf = (runner: Pick<Runner, 'path'>) => runner.path.length - 1

function scoreOf(race: Race, runner: Runner): WikiScore {
  const seconds = runner.finishedAt !== null && race.startAt !== null ? runner.finishedAt - race.startAt : null
  return { path: runner.path, seconds, hidden: runner.hidden }
}

function winnerOf(from: WikiScore, to: WikiScore): Side | 'draw' {
  if (from.seconds === null || to.seconds === null) {
    if (from.seconds === to.seconds) return 'draw'
    return from.seconds === null ? 'to' : 'from'
  }
  if (from.seconds !== to.seconds) return from.seconds < to.seconds ? 'from' : 'to'
  const [a, b] = [clicksOf(from), clicksOf(to)]
  return a === b ? 'draw' : a < b ? 'from' : 'to'
}

/**
 * Seconds a decision waits past the moment that settles it. A click is timed
 * before it is written, so one timed in the same second (or just before the
 * deadline) can still be landing; it must not miss a decision made meanwhile.
 */
export const SETTLE_SLACK_S = 3

/** Whether nothing can change the winner any more. */
function settled(race: Race, from: Runner, to: Runner, now: number): boolean {
  if (now >= race.deadline + SETTLE_SLACK_S) return true
  const done = [from.finishedAt, to.finishedAt].filter((t): t is number => t !== null)
  if (done.length === 2) return true
  // The first one there has won once their second is over: a tie needs the same second.
  return done.length === 1 && now > done[0]! + SETTLE_SLACK_S
}

/**
 * The result once it is known. First to the target wins, tie on time: fewer
 * clicks; nobody there by the deadline: a draw. Null while it can still change.
 */
export function decideRace(race: Race, from: Runner, to: Runner, now: number): GameResult | null {
  if (!settled(race, from, to, now)) return null
  const [a, b] = [scoreOf(race, from), scoreOf(race, to)]
  return { game: 'wiki', winner: winnerOf(a, b), lang: race.lang, start: race.start, target: race.target, from: a, to: b }
}
