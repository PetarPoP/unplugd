import { describe, expect, it } from 'vitest'
import { CLAIM_MARGIN_S, phaseOf } from './phase'

const c = { startsAt: 1000, endsAt: 4000, settleAfter: 5000 }

describe('phaseOf', () => {
  it('switches exactly at the start, the end and settleAfter plus the margin', () => {
    expect(phaseOf(c, 999)).toBe('upcoming')
    expect(phaseOf(c, 1000)).toBe('running')
    expect(phaseOf(c, 3999)).toBe('running')
    expect(phaseOf(c, 4000)).toBe('waiting')
    expect(phaseOf(c, 5000 + CLAIM_MARGIN_S - 1)).toBe('waiting')
    expect(phaseOf(c, 5000 + CLAIM_MARGIN_S)).toBe('claim')
  })
})
