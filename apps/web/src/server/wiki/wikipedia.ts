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

const ARTICLE_TTL_S = 24 * 60 * 60
const MEMORY_LIMIT = 200
const memory = new Map<string, Article>()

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

/** The Worker's shared HTTP cache, when there is one (not in tests). */
function edgeCache(): Cache | null {
  const store = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches
  return store?.default ?? null
}

async function fetchParsed(url: string): Promise<ParseResponse> {
  const cache = edgeCache()
  const key = new Request(url)
  const cached = await cache?.match(key)
  if (cached) return (await cached.json()) as ParseResponse
  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT, 'api-user-agent': USER_AGENT } })
  if (!response.ok) throw new WikiError('unavailable')
  const body = (await response.json()) as ParseResponse
  if (body.parse && cache) {
    const copy = new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${ARTICLE_TTL_S}` } })
    await cache.put(key, copy)
  }
  return body
}

/** An article by title, from memory, the edge cache or Wikipedia. */
export async function loadArticle(lang: WikiLang, title: string): Promise<Article> {
  const key = `${lang}:${normalizeTitle(title)}`
  const known = memory.get(key)
  if (known) return known
  const article = articleFrom(await fetchParsed(apiUrl(lang, normalizeTitle(title))))
  if (memory.size >= MEMORY_LIMIT) memory.delete(memory.keys().next().value!)
  memory.set(key, article)
  return article
}
