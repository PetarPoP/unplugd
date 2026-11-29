// Start and target articles for a wiki race (T47). Each pair is a few clicks
// apart through well-linked articles (a country, a science, a famous person),
// so a race takes minutes, not an evening. The server picks one at random.
import type { WikiLang } from '../../lib/games/types'

export const PAIRS: Record<WikiLang, readonly (readonly [string, string])[]> = {
  en: [
    ['Hvar', 'Nikola Tesla'],
    ['Pizza', 'Moon'],
    ['Football', 'Albert Einstein'],
    ['Coffee', 'Roman Empire'],
    ['Smartphone', 'Ancient Egypt'],
    ['Basketball', 'Mount Everest'],
    ['Chocolate', 'World War II'],
    ['Dubrovnik', 'Jupiter'],
  ],
  hr: [
    ['Hvar', 'Nikola Tesla'],
    ['Pizza', 'Mjesec'],
    ['Nogomet', 'Albert Einstein'],
    ['Kava', 'Rimsko Carstvo'],
    ['Dubrovnik', 'Jupiter'],
    ['Košarka', 'Mount Everest'],
    ['Čokolada', 'Drugi svjetski rat'],
    ['Zagreb', 'Drevni Egipat'],
  ],
}

/** A random pair; `random` is injectable for the tests. */
export function pickPair(lang: WikiLang, random = Math.random): readonly [string, string] {
  const pairs = PAIRS[lang]
  return pairs[Math.floor(random() * pairs.length)]!
}
