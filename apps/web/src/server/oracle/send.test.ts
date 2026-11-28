// Which failures of report_day are final (400 to the phone) and which are
// ours to retry (503): only errors raised by the program itself are final.
import { SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, SolanaError } from '@solana/kit'
import { describe, expect, it } from 'vitest'
import { programErrorName } from './send'

const custom = (code: number) => new SolanaError(SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM, { code, index: 0 })

describe('programErrorName', () => {
  it('names the program errors from the IDL', () => {
    expect(programErrorName(custom(6014))).toBe('DayAlreadyReported')
    expect(programErrorName(custom(6015))).toBe('DayNotOver')
    expect(programErrorName(custom(6012))).toBe('NotOracle')
  })

  it('finds the program error inside the causes of a send failure', () => {
    expect(programErrorName(new Error('send failed', { cause: custom(6017) }))).toBe('ChallengeSettled')
  })

  it('treats a missing Participant as a user who never joined', () => {
    expect(programErrorName(custom(3012))).toBe('not-a-participant')
  })

  it('returns null for network and RPC failures, so the phone retries', () => {
    const http = new SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, { headers: new Headers(), message: '429', statusCode: 429 })
    expect(programErrorName(http)).toBeNull()
    expect(programErrorName(new Error('fetch failed'))).toBeNull()
  })
})
