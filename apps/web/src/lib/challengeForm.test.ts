import { describe, expect, it } from 'vitest'
import { DEMO_DAY_SECONDS, formProblem, type ChallengeForm } from './challengeForm'

const valid: ChallengeForm = {
  goalLabel: 'Weekend on Hvar',
  dailyLimitMin: 180,
  stake: 50_000_000n,
  goal: 200_000_000n,
  days: 14,
  daySeconds: 86_400,
}

describe('formProblem', () => {
  it('accepts a normal challenge', () => {
    expect(formProblem(valid)).toBeNull()
  })

  it('needs a goal name of 1 to 40 bytes', () => {
    expect(formProblem({ ...valid, goalLabel: '   ' })).toBe('name')
    // 20 two-byte letters fit, 21 do not.
    expect(formProblem({ ...valid, goalLabel: 'č'.repeat(20) })).toBeNull()
    expect(formProblem({ ...valid, goalLabel: 'č'.repeat(21) })).toBe('nameTooLong')
  })

  it('needs a limit inside the day', () => {
    expect(formProblem({ ...valid, dailyLimitMin: 0 })).toBe('limit')
    expect(formProblem({ ...valid, dailyLimitMin: 1440 })).toBeNull()
    expect(formProblem({ ...valid, dailyLimitMin: 1441 })).toBe('limit')
  })

  it('needs a demo day limit shorter than the day', () => {
    const demo = { ...valid, daySeconds: DEMO_DAY_SECONDS }
    expect(formProblem({ ...demo, dailyLimitMin: 5 })).toBeNull()
    expect(formProblem({ ...demo, dailyLimitMin: 10 })).toBe('limitDemo')
    expect(formProblem({ ...demo, dailyLimitMin: 180 })).toBe('limitDemo')
  })

  it('allows 1 to 64 days', () => {
    expect(formProblem({ ...valid, days: 0 })).toBe('days')
    expect(formProblem({ ...valid, days: 64 })).toBeNull()
    expect(formProblem({ ...valid, days: 65 })).toBe('days')
  })

  it('needs at least one base unit lost per day, and a pool target', () => {
    expect(formProblem({ ...valid, stake: 13n })).toBe('stake')
    // Free play: nothing at stake at all.
    expect(formProblem({ ...valid, stake: 0n })).toBeNull()
    expect(formProblem({ ...valid, goal: 0n })).toBe('goal')
    // Both are u64 on-chain.
    expect(formProblem({ ...valid, goal: 2n ** 64n })).toBe('goal')
    expect(formProblem({ ...valid, stake: 2n ** 64n })).toBe('stake')
  })
})
