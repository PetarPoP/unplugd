// The screens' side of every 1v1 duel game (T44, T47): how the duel screen
// offers it and how Home shows it. The server side is src/server/games/index.ts.
// Adding a game: src/lib/games/README.md.
import type { ComponentType } from 'react'
import { BookIcon, PhoneOffBigIcon } from '../../components/icons'
import { MonoLabel, SlideThumb } from '../../components/ui'
import { useI18n } from '../i18n'
import type { Messages } from '../i18n/en'
import type { Locale } from '../prefs'
import type { DuelGame, GameResult, Side, WikiLang } from './types'
import { clicksOf, DEFAULT_WIKI_LENGTH_MIN, isWikiLang, WIKI_LANGS, WIKI_LENGTHS_MIN, type WikiLengthMin } from './wiki'

type Named = { name: string }

/** The game's own choices on the duel screen; the value goes to the server as `options`. */
export interface OptionsProps {
  value: unknown
  onChange: (options: unknown) => void
}

export interface GameScreens {
  id: DuelGame
  Icon: ComponentType<{ size?: number }>
  name: (t: Messages) => string
  rules: (t: Messages) => string
  /** The body of the card that asks the other player to accept. */
  inboxBody: (t: Messages) => string
  /** An accepted duel without a result yet. */
  awaiting: (t: Messages, other: Named) => string
  /** The line under a decided duel, from my side. */
  score: (t: Messages, result: GameResult, mine: Side, other: Named) => string | null
  /** Choices before sending, if the game has any, and where they start for a player in `locale`. */
  options?: { initial: (locale: Locale) => unknown; Picker: ComponentType<OptionsProps> }
  /** Where an accepted duel is played in the app; a game decided by itself (screen time) has none. */
  play?: { to: '/race/$duelId'; label: (t: Messages) => string }
}

const other = (side: Side): Side => (side === 'from' ? 'to' : 'from')

const sot: GameScreens = {
  id: 'sot',
  Icon: PhoneOffBigIcon,
  name: (t) => t.duel.sotName,
  rules: (t) => t.duel.sotRules,
  inboxBody: (t) => t.duel.inboxBody,
  awaiting: (t, p) => t.duel.awaitingResult(p),
  score: (t, r, mine, p) => (r.game === 'sot' ? `${t.common.you} ${t.duel.min(r[mine])} · ${p.name} ${t.duel.min(r[other(mine)])}` : null),
}

interface WikiOptions {
  lang: WikiLang
  minutes: WikiLengthMin
}

/** A row of choices with a sliding thumb, as elsewhere on the duel screen. */
function Choice<T extends string | number>({ label, values, value, text, onPick }: { label: string; values: readonly T[]; value: T; text: (v: T) => string; onPick: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <MonoLabel>{label}</MonoLabel>
      <div role="group" aria-label={label} className={`relative grid gap-1.5 rounded-[22px] bg-card p-1.5 ${values.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <SlideThumb count={values.length} index={values.indexOf(value)} pad="0.375rem" gap="0.375rem" className="rounded-[17px]" />
        {values.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onPick(v)}
            className={`relative min-h-[52px] rounded-[17px] font-display text-xl font-bold ${value === v ? 'text-on-accent' : 'text-muted'}`}
          >
            {text(v)}
          </button>
        ))}
      </div>
    </div>
  )
}

function WikiOptionsPicker({ value, onChange }: OptionsProps) {
  const { t } = useI18n()
  const options = value as WikiOptions
  return (
    <>
      <Choice label={t.wiki.language} values={WIKI_LANGS} value={options.lang} text={(l) => t.wiki.languages[l]} onPick={(lang) => onChange({ ...options, lang })} />
      <Choice label={t.wiki.length} values={WIKI_LENGTHS_MIN} value={options.minutes} text={(m) => t.wiki.minutes(m)} onPick={(minutes) => onChange({ ...options, minutes })} />
    </>
  )
}

const wikiScore = (t: Messages, s: { seconds: number | null; path: string[] }) =>
  s.seconds === null ? t.wiki.notThere : `${t.wiki.seconds(s.seconds)}, ${t.wiki.clickCount(clicksOf(s))}`

const wiki: GameScreens = {
  id: 'wiki',
  Icon: BookIcon,
  name: (t) => t.wiki.name,
  rules: (t) => t.wiki.rules,
  inboxBody: (t) => t.wiki.inboxBody,
  awaiting: (t, p) => t.wiki.awaiting(p),
  score: (t, r, mine, p) => (r.game === 'wiki' ? t.wiki.score(wikiScore(t, r[mine]), p.name, wikiScore(t, r[other(mine)])) : null),
  options: {
    initial: (locale): WikiOptions => ({ lang: isWikiLang(locale) ? locale : 'en', minutes: DEFAULT_WIKI_LENGTH_MIN }),
    Picker: WikiOptionsPicker,
  },
  play: { to: '/race/$duelId', label: (t) => t.wiki.play },
}

/** In the order the duel screen offers them. */
export const GAME_SCREENS: Record<DuelGame, GameScreens> = { sot, wiki }
