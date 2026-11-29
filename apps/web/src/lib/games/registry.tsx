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
import { clicksOf, isWikiLang, WIKI_LANGS } from './wiki'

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

function WikiLangPicker({ value, onChange }: OptionsProps) {
  const { t } = useI18n()
  const { lang } = value as { lang: WikiLang }
  const pick = (next: WikiLang) => onChange({ lang: next })
  return (
    <div className="flex flex-col gap-2">
      <MonoLabel>{t.wiki.language}</MonoLabel>
      <div role="group" aria-label={t.wiki.language} className="relative grid grid-cols-2 gap-1.5 rounded-[22px] bg-card p-1.5">
        <SlideThumb count={2} index={WIKI_LANGS.indexOf(lang)} pad="0.375rem" gap="0.375rem" className="rounded-[17px]" />
        {WIKI_LANGS.map((l) => (
          <button
            key={l}
            type="button"
            aria-pressed={lang === l}
            onClick={() => pick(l)}
            className={`relative min-h-[52px] rounded-[17px] font-display text-xl font-bold ${lang === l ? 'text-on-accent' : 'text-muted'}`}
          >
            {t.wiki.languages[l]}
          </button>
        ))}
      </div>
    </div>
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
  options: { initial: (locale) => ({ lang: isWikiLang(locale) ? locale : 'en' }), Picker: WikiLangPicker },
  play: { to: '/race/$duelId', label: (t) => t.wiki.play },
}

/** In the order the duel screen offers them. */
export const GAME_SCREENS: Record<DuelGame, GameScreens> = { sot, wiki }
