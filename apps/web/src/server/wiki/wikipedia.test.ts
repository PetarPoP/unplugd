import { describe, expect, it } from 'vitest'
import { articleFrom } from './wikipedia'

describe('articleFrom', () => {
  it('keeps only links to articles that exist, normalized and once', () => {
    const article = articleFrom({
      parse: {
        title: 'Hvar',
        text: '<p>Hvar</p>',
        links: [
          { ns: 0, title: 'Croatia', exists: true },
          { ns: 0, title: 'croatia', exists: true },
          { ns: 0, title: 'Stari Grad Plain', exists: false },
          { ns: 6, title: 'File:Hvar.jpg', exists: true },
          { ns: 14, title: 'Category:Islands', exists: true },
        ],
      },
    })
    expect(article).toEqual({ title: 'Hvar', html: '<p>Hvar</p>', links: ['Croatia'] })
  })

  it('tells a missing article from Wikipedia being unavailable', () => {
    expect(() => articleFrom({ error: { code: 'missingtitle' } })).toThrow('missing')
    expect(() => articleFrom({ error: { code: 'ratelimited' } })).toThrow('unavailable')
  })
})
