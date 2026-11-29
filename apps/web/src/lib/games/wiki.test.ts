import { describe, expect, it } from 'vitest'
import { applyClick, clickProblem, deadlineAtStart, decideRace, newRunner, normalizeTitle, SETTLE_SLACK_S, type Race, type Runner } from './wiki'

const race: Race = { lang: 'en', start: 'Hvar', target: 'Nikola Tesla', startAt: 1000, deadline: 5000, lengthS: null }
const links = new Set(['Adriatic Sea', 'Croatia', 'Split, Croatia'])

/** A runner who followed `path` (start first) and reached the target at `finishedAt`. */
const runner = (path: string[], finishedAt: number | null = null, hidden = 0): Runner => ({ path, finishedAt, hidden })

describe('normalizeTitle', () => {
  it('compares titles like Wikipedia', () => {
    expect(normalizeTitle('nikola_Tesla#Early_years')).toBe('Nikola Tesla')
    expect(normalizeTitle('  split,  Croatia ')).toBe('Split, Croatia')
  })
})

describe('clickProblem', () => {
  const start = newRunner(race)

  it('takes a click on a link that is on the current article', () => {
    expect(clickProblem(race, start, { from: 'Hvar', link: 'croatia' }, links, 1001)).toBeNull()
  })

  it('refuses a link that is not on the article', () => {
    expect(clickProblem(race, start, { from: 'Hvar', link: 'Nikola Tesla' }, links, 1001)).toBe('not-a-link')
  })

  it('refuses a click from anywhere but the current article (wrong start, replay, second tab)', () => {
    expect(clickProblem(race, start, { from: 'Croatia', link: 'Adriatic Sea' }, links, 1001)).toBe('out-of-step')
    const moved = applyClick(race, start, 'Croatia', 1002)
    // The same click again: the player is no longer on Hvar.
    expect(clickProblem(race, moved, { from: 'Hvar', link: 'Croatia' }, links, 1003)).toBe('out-of-step')
  })

  it('refuses clicks before the start, after the deadline and after finishing', () => {
    expect(clickProblem({ ...race, startAt: null }, start, { from: 'Hvar', link: 'Croatia' }, links, 1001)).toBe('not-started')
    expect(clickProblem(race, start, { from: 'Hvar', link: 'Croatia' }, links, 999)).toBe('not-started')
    expect(clickProblem(race, start, { from: 'Hvar', link: 'Croatia' }, links, 5000)).toBe('over')
    const done = runner(['Hvar', 'Nikola Tesla'], 1500)
    expect(clickProblem(race, done, { from: 'Nikola Tesla', link: 'Croatia' }, links, 1600)).toBe('finished')
  })
})

describe('deadlineAtStart', () => {
  it('ends the race its length after the start, never past the end of the day', () => {
    expect(deadlineAtStart({ deadline: 5000, lengthS: 300 }, 1000)).toBe(1300)
    expect(deadlineAtStart({ deadline: 5000, lengthS: 600 }, 4800)).toBe(5000)
    // A race sent before it had a length runs to the end of the day.
    expect(deadlineAtStart({ deadline: 5000, lengthS: null }, 1000)).toBe(5000)
  })
})

describe('applyClick', () => {
  it('follows redirects and finishes on the target', () => {
    const r = applyClick(race, newRunner(race), 'nikola_Tesla', 1200)
    expect(r).toEqual({ path: ['Hvar', 'Nikola Tesla'], finishedAt: 1200, hidden: 0 })
  })
})

describe('decideRace', () => {
  it('waits while the result can still change', () => {
    expect(decideRace(race, runner(['Hvar']), runner(['Hvar']), 2000)).toBeNull()
    // Finished this very second: the other could still tie.
    expect(decideRace(race, runner(['Hvar', 'Nikola Tesla'], 2000), runner(['Hvar']), 2000)).toBeNull()
  })

  it('gives it to the first one there, a few seconds after their second is over', () => {
    const [behind, first] = [runner(['Hvar', 'Croatia']), runner(['Hvar', 'Nikola Tesla'], 1300, 2)]
    // A click timed in the same second may still be on its way to the database.
    expect(decideRace(race, behind, first, 1300 + SETTLE_SLACK_S)).toBeNull()
    const result = decideRace(race, behind, first, 1300 + SETTLE_SLACK_S + 1)
    expect(result).toMatchObject({ game: 'wiki', winner: 'to', start: 'Hvar', target: 'Nikola Tesla' })
    expect(result?.game === 'wiki' && result.to).toEqual({ path: ['Hvar', 'Nikola Tesla'], seconds: 300, hidden: 2 })
    expect(result?.game === 'wiki' && result.from.seconds).toBeNull()
  })

  it('breaks a tie on time with fewer clicks, and calls an equal race a draw', () => {
    const long = runner(['Hvar', 'Croatia', 'Nikola Tesla'], 1300)
    const short = runner(['Hvar', 'Nikola Tesla'], 1300)
    expect(decideRace(race, long, short, 1300)?.winner).toBe('to')
    expect(decideRace(race, short, short, 1300)?.winner).toBe('draw')
  })

  it('is a draw when nobody gets there by the deadline, once the last clicks had time to land', () => {
    expect(decideRace(race, runner(['Hvar']), runner(['Hvar', 'Croatia']), 5000)).toBeNull()
    expect(decideRace(race, runner(['Hvar']), runner(['Hvar', 'Croatia']), 5000 + SETTLE_SLACK_S)?.winner).toBe('draw')
  })
})
