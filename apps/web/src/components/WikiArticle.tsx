// A Wikipedia article inside the app for the wiki race (T47): no iframe, no
// address bar, no search. The HTML is sanitized, images and page furniture are
// dropped, and only links to articles the server counts as links on this page
// stay clickable (as buttons); every other link becomes plain text.
import DOMPurify from 'dompurify'
import { useLayoutEffect, useRef } from 'react'
import { normalizeTitle } from '../lib/games/wiki'
import type { WikiLang } from '../lib/games/types'
import type { Article } from '../lib/games/wikiClient'
import { useI18n } from '../lib/i18n'

/** Edit links, footnotes, navigation boxes and maintenance notices: not part of the text. */
const FURNITURE = [
  '.mw-editsection',
  '.reference',
  '.reflist',
  '.mw-references-wrap',
  '.navbox',
  '.navbox-styles',
  '.metadata',
  '.ambox',
  '.sistersitebox',
  '.noprint',
  '.mw-empty-elt',
  '.thumb',
  '.gallery',
  '.infobox-image',
  '.switcher-container',
  'table.sidebar',
].join(',')

/** The article a `/wiki/Title` link points to, or null for any other link. */
function linkTarget(href: string | null): string | null {
  if (!href?.startsWith('/wiki/')) return null
  try {
    return normalizeTitle(decodeURIComponent(href.slice('/wiki/'.length)))
  } catch {
    return null
  }
}

function articleNodes(article: Article): DocumentFragment {
  const fragment = DOMPurify.sanitize(article.html, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: ['img', 'picture', 'figure', 'video', 'audio', 'source', 'svg', 'math', 'style', 'link', 'meta', 'map', 'form', 'input', 'button'],
    FORBID_ATTR: ['style', 'id', 'srcset', 'tabindex'],
    ALLOW_DATA_ATTR: false,
  })
  for (const node of fragment.querySelectorAll(FURNITURE)) node.remove()
  const links = new Set(article.links)
  for (const a of fragment.querySelectorAll('a')) {
    const target = linkTarget(a.getAttribute('href'))
    if (target && links.has(target)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.link = target
      button.append(...a.childNodes)
      a.replaceWith(button)
    } else {
      a.replaceWith(...a.childNodes)
    }
  }
  return fragment
}

const sourceUrl = (lang: WikiLang, title: string) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`

export function WikiArticle({ article, lang, busy, onLink }: { article: Article; lang: WikiLang; busy: boolean; onLink: (title: string) => void }) {
  const { t } = useI18n()
  const body = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    body.current?.replaceChildren(articleNodes(article))
    window.scrollTo({ top: 0 })
  }, [article])

  return (
    <article aria-busy={busy} className={`flex flex-col gap-3 ${busy ? 'opacity-60' : ''}`}>
      <h2 className="m-0 font-display text-[30px] leading-tight font-extrabold">{article.title}</h2>
      <div
        ref={body}
        className="wiki-article"
        onClick={(e) => {
          const link = (e.target as Element).closest<HTMLButtonElement>('button[data-link]')
          if (link && !busy) onLink(link.dataset.link!)
        }}
      />
      <footer className="border-t border-track pt-3 text-xs text-muted">
        {t.wiki.attribution}{' '}
        <a href={sourceUrl(lang, article.title)} target="_blank" rel="noopener noreferrer" className="underline">
          {t.wiki.source}
        </a>
      </footer>
    </article>
  )
}
