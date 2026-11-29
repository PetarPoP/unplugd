// Wikipedia for the wiki race (T47), server side: the article's HTML for our
// viewer and the list of article links on it, which the click check uses.
// MediaWiki Action API (`action=parse`), with a descriptive User-Agent as
// Wikimedia's policy asks, and a cache so a race does not fetch an article twice.
import type { WikiLang } from '../../lib/games/types'
import { normalizeTitle } from '../../lib/games/wiki'

export interface Article {
  /** The article's title after redirects. */
  title: string
  /** Rendered HTML of the article body; the page sanitizes it before showing it. */
  html: string
  /** Titles of the articles it links to (main namespace, pages that exist), normalized. */
  links: string[]
}

/** Wikimedia asks for a User-Agent that names the tool and how to reach its makers. */
export const USER_AGENT = 'unplugd-wiki-race/1.0 (https://github.com/PetarPoP/unplugd)'

export class WikiError extends Error {
  constructor(readonly code: 'missing' | 'unavailable') {
    super(code)
  }
}

const FETCH_TIMEOUT_MS = 8000
/**
 * The per-isolate cache, capped by size: hub articles are 1–2 MB of HTML and a
 * Worker has 128 MB. (The Cache API does nothing on workers.dev, so this is the cache.)
 */
const MEMORY_LIMIT_CHARS = 8_000_000
const memory = new Map<string, Article>()
let memoryChars = 0

const sizeOf = (a: Article) => a.html.length + a.links.reduce((n, l) => n + l.length, 0)

function remember(key: string, article: Article): void {
  memory.set(key, article)
  memoryChars += sizeOf(article)
  for (const [oldest, cached] of memory) {
    if (memoryChars <= MEMORY_LIMIT_CHARS || oldest === key) break
    memory.delete(oldest)
    memoryChars -= sizeOf(cached)
  }
}

function apiUrl(lang: WikiLang, title: string): string {
  const params = new URLSearchParams({
    action: 'parse',
    page: title,
    prop: 'text|links',
    redirects: '1',
    disableeditsection: '1',
    disabletoc: '1',
    format: 'json',
    formatversion: '2',
  })
  return `https://${lang}.wikipedia.org/w/api.php?${params}`
}

interface ParseResponse {
  parse?: { title: string; text: string; links?: { ns: number; title: string; exists?: boolean }[] }
  error?: { code: string }
}

/** The article from a parse answer; exported for the tests. */
export function articleFrom(body: ParseResponse): Article {
  if (!body.parse) throw new WikiError(body.error?.code === 'missingtitle' ? 'missing' : 'unavailable')
  const links = (body.parse.links ?? []).filter((l) => l.ns === 0 && l.exists !== false).map((l) => normalizeTitle(l.title))
  return { title: normalizeTitle(body.parse.title), html: body.parse.text, links: [...new Set(links)] }
}

/** Any failure to get an answer (network, timeout, status, not JSON) is 'unavailable'. */
async function fetchParsed(url: string): Promise<ParseResponse> {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, 'api-user-agent': USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!response.ok) throw new WikiError('unavailable')
    return (await response.json()) as ParseResponse
  } catch (e) {
    throw e instanceof WikiError ? e : new WikiError('unavailable')
  }
}

/** An article by title, from memory or Wikipedia. */
export async function loadArticle(lang: WikiLang, title: string): Promise<Article> {
  const key = `${lang}:${normalizeTitle(title)}`
  const known = memory.get(key)
  if (known) return known
  const article = articleFrom(await fetchParsed(apiUrl(lang, normalizeTitle(title))))
  remember(key, article)
  return article
}
