import { describe, expect, it } from 'vitest'
import { formatCountdown, formatMinutes } from './format'

describe('formatCountdown', () => {
  it('shows days and hours, hours and minutes, or minutes and seconds', () => {
    expect(formatCountdown(2 * 86_400 + 4 * 3600 + 59)).toBe('2d 4h')
    expect(formatCountdown(3 * 3600 + 5 * 60 + 30)).toBe('3h 05m')
    expect(formatCountdown(4 * 60 + 9)).toBe('4:09')
    expect(formatCountdown(-5)).toBe('0:00')
  })
})

describe('formatMinutes', () => {
  it('marks minutes over the limit and unknown minutes', () => {
    expect(formatMinutes(166)).toBe('2h 46m')
    expect(formatMinutes(-25)).toBe('+25m')
    expect(formatMinutes(null)).toBe('—')
  })
})
