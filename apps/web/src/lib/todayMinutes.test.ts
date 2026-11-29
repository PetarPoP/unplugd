import { describe, expect, it } from 'vitest'
import { currentDayStart } from './todayMinutes'

describe('currentDayStart', () => {
  it("finds the start of the day that runs now, in the challenge's day length", () => {
    const c = { startsAt: 1000, daySeconds: 600 }
    expect(currentDayStart(c, 1000)).toBe(1000)
    expect(currentDayStart(c, 1599)).toBe(1000)
    expect(currentDayStart(c, 1600)).toBe(1600)
    expect(currentDayStart({ startsAt: 0, daySeconds: 86_400 }, 90_000)).toBe(86_400)
  })
})
