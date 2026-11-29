import { describe, expect, it } from 'vitest'
import { checkNew, startOf, type NewFreeChallenge } from './rules'

const NOW = 1_800_000_000
const ok: NewFreeChallenge = { goalLabel: '  Hvar ', team: true, dailyLimitMin: 5, days: 3, daySeconds: 600 }

describe('checkNew', () => {
  it('accepts a demo challenge and trims the goal', () => {
    expect(checkNew(ok)).toBe('Hvar')
    expect(checkNew({ ...ok, daySeconds: 86_400, dailyLimitMin: 180 })).toBe('Hvar')
  })

  it('follows the program: days, whole-minute days, and a limit that fits the day', () => {
    const bad: Partial<NewFreeChallenge>[] = [
      { goalLabel: ' ' },
      { goalLabel: 'x'.repeat(41) },
      { days: 0 },
      { days: 65 },
      { daySeconds: 60 },
      { daySeconds: 150 },
      { daySeconds: 100_000 },
      { dailyLimitMin: 10 },
      { dailyLimitMin: 0 },
      { dailyLimitMin: 2.5 },
    ]
    for (const change of bad) expect(() => checkNew({ ...ok, ...change }), JSON.stringify(change)).toThrow()
  })
})

describe('startOf', () => {
  it('starts a demo challenge a minute from now', () => {
    expect(startOf(600, NOW + 5000, NOW)).toBe(NOW + 60)
  })

  it("starts a real one at the player's next midnight, if that is within a day", () => {
    expect(startOf(86_400, NOW + 3600, NOW)).toBe(NOW + 3600)
    expect(startOf(86_400, NOW - 1, NOW)).toBe(NOW + 60)
    expect(startOf(86_400, NOW + 200_000, NOW)).toBe(NOW + 60)
    expect(startOf(86_400, 'tonight', NOW)).toBe(NOW + 60)
  })
})
