import { describe, expect, it } from 'vitest'
import { resolveSot } from './sot'

describe('resolveSot', () => {
  it('gives the win to fewer minutes', () => {
    expect(resolveSot(30, 45).winner).toBe('from')
    expect(resolveSot(45, 30).winner).toBe('to')
  })
  it('draws on equal minutes', () => {
    expect(resolveSot(20, 20)).toEqual({ game: 'sot', winner: 'draw', from: 20, to: 20 })
  })
})
