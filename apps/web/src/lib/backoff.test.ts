import { describe, expect, it } from 'vitest'
import { retryDelayMs } from './backoff'

describe('retryDelayMs', () => {
  it('doubles from 15 s and stops at 5 minutes', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(retryDelayMs)).toEqual([15_000, 30_000, 60_000, 120_000, 240_000, 300_000, 300_000, 300_000])
  })
})
