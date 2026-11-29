import { afterEach, describe, expect, it, vi } from 'vitest'
import { articleFrom, loadArticle, visibleLinks } from './wikipedia'

describe('articleFrom', () => {
  it('keeps only links to articles that exist, normalized and once', () => {
    const html = '<p><a href="/wiki/Croatia">Croatia</a>, <a href="/wiki/croatia">again</a>, <a href="/wiki/Stari_Grad_Plain">plain</a></p>'
    const article = articleFrom({
      parse: {
        title: 'Hvar',
        text: html,
        links: [
          { ns: 0, title: 'Croatia', exists: true },
          { ns: 0, title: 'croatia', exists: true },
          { ns: 0, title: 'Stari Grad Plain', exists: false },
          { ns: 6, title: 'File:Hvar.jpg', exists: true },
          { ns: 14, title: 'Category:Islands', exists: true },
        ],
      },
    })
    expect(article).toEqual({ title: 'Hvar', html, links: ['Croatia'] })
  })

  it('leaves out links the viewer does not show (navigation boxes, references)', () => {
    const html =
      '<p><a href="/wiki/Croatia">Croatia</a></p>' +
      '<div class="navbox"><a href="/wiki/Vis">Vis</a></div>' +
      '<div class="reflist"><a href="/wiki/ISBN_(identifier)">ISBN</a></div>'
    const links = ['Croatia', 'Vis', 'ISBN (identifier)'].map((title) => ({ ns: 0, title, exists: true }))
    expect(articleFrom({ parse: { title: 'Hvar', text: html, links } }).links).toEqual(['Croatia'])
  })

  it('tells a missing article from Wikipedia being unavailable', () => {
    expect(() => articleFrom({ error: { code: 'missingtitle' } })).toThrow('missing')
    expect(() => articleFrom({ error: { code: 'ratelimited' } })).toThrow('unavailable')
  })
})

describe('visibleLinks', () => {
  it('skips furniture and hidden elements with everything inside them, and nothing after them', () => {
    const html =
      '<table class="infobox"><thead><tr><th><a href="/wiki/Hidden_head">x</a></th></tr></thead>' +
      '<tbody><tr><td><a href="/wiki/Split,_Croatia">Split</a><br></td></tr></tbody></table>' +
      '<div class="mw-references-wrap"><div><a href="/wiki/Deep">deep</a></div></div>' +
      '<span class="nowrap sidebar"><a href="/wiki/Side">side</a></span>' +
      '<p title="a > b"><a class="mw-redirect" href="/wiki/AT%26T">AT&amp;T</a> <a href="/wiki/Tom_%26_Jerry">x</a></p>' +
      '<p><a href="/w/index.php?title=Red&amp;action=edit">red link</a> <a href="https://example.org/">out</a> <a href="/wiki/Nikola_Tesla#Early_years">Tesla</a></p>'
    expect([...visibleLinks(html)]).toEqual(['Split, Croatia', 'AT&T', 'Tom & Jerry', 'Nikola Tesla'])
  })
})

describe('loadArticle', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('fetches an article opened by two players at once only once', async () => {
    const fetch = vi.fn(async () => Response.json({ parse: { title: 'Brač', text: '<p>Brač</p>', links: [] } }))
    vi.stubGlobal('fetch', fetch)
    const [a, b] = await Promise.all([loadArticle('hr', 'Brač'), loadArticle('hr', 'brač')])
    expect(a).toBe(b)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('fetches again after a failed fetch', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })))
    await expect(loadArticle('hr', 'Šolta')).rejects.toThrow('unavailable')
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ parse: { title: 'Šolta', text: '', links: [] } })))
    expect((await loadArticle('hr', 'Šolta')).title).toBe('Šolta')
  })
})
