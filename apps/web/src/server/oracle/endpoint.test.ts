// The status codes are a contract with the Android app (T24): 400 / 401
// make it drop a day, 503 makes it keep the day and retry.
import type { Signature } from '@solana/kit'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { handleReportRequest } from './endpoint'
import * as report from './report'
import * as send from './send'
import { newSigner, signedReport } from './test-helpers'

vi.mock('./report', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./report')>()
  return { ...actual, verifyDayReport: vi.fn(actual.verifyDayReport) }
})

// No chain in unit tests: each test says what sending `report_day` returns.
vi.mock('./send', () => ({ sendReportDay: vi.fn() }))

let body: Awaited<ReturnType<typeof signedReport>>

beforeAll(async () => {
  const [wallet, device, challenge] = await Promise.all([newSigner(), newSigner(), newSigner()])
  body = await signedReport(wallet, device, challenge.address)
})

function post(payload: unknown) {
  return handleReportRequest(
    new Request('http://localhost/api/sot/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    }),
  )
}

describe('POST /api/sot/report, free play (T40)', () => {
  it('stores a free challenge in the database and never sends it on-chain', async () => {
    const db = await import('../db/reports')
    const spy = vi.spyOn(db, 'storeFreeReport').mockResolvedValueOnce({ ok: true, stored: true })
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.mocked(send.sendReportDay).mockClear()
    const res = await handleReportRequest(
      new Request('http://localhost/api/sot/report', { method: 'POST', body: JSON.stringify(body) }),
      {} as import('../db/store').Db,
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ stored: true })
    expect(send.sendReportDay).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('rejects a self-report for a challenge that is not free: on-chain needs the wallet link', async () => {
    const device = await newSigner()
    const self = { ...(await signedReport(device, device, (await newSigner()).address)), linkSignature: '' }
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.mocked(send.sendReportDay).mockClear()
    const res = await post(self)
    expect(res.status).toBe(400)
    expect(send.sendReportDay).not.toHaveBeenCalled()
  })
})

describe('POST /api/sot/report', () => {
  it('answers 200 with the signature once report_day is confirmed', async () => {
    vi.mocked(send.sendReportDay).mockResolvedValueOnce({ ok: true, signature: 'sig1' as Signature })
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const res = await post(body)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ signature: 'sig1' })
    expect(send.sendReportDay).toHaveBeenLastCalledWith(
      expect.objectContaining({ user: body.wallet, challenge: body.challenge, day: body.day, minutes: body.minutes }),
    )
  })

  it('answers 400 when the program rejects the day for good', async () => {
    vi.mocked(send.sendReportDay).mockResolvedValueOnce({ ok: false, reason: 'rejected', error: 'DayAlreadyReported' })
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const res = await post(body)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'DayAlreadyReported' })
  })

  it('tells the phone when to come back for a day that is not over yet', async () => {
    vi.mocked(send.sendReportDay).mockResolvedValueOnce({ ok: false, reason: 'unavailable', error: 'DayNotOver', retryAfter: 120 })
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('120')
    expect(await res.json()).toEqual({ error: 'DayNotOver' })
  })

  it('keeps the day queued with 503 and Retry-After when sending fails on our side', async () => {
    vi.mocked(send.sendReportDay).mockResolvedValueOnce({ ok: false, reason: 'unavailable', error: 'rpc down' })
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('300')
    expect(await res.json()).toEqual({ error: 'report-day-unavailable' })
  })

  it('answers 401 to a bad signature', async () => {
    const res = await post({ ...body, minutes: 12 })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'bad-report-signature' })
  })

  it.each([
    ['broken JSON', '{oops'],
    ['an invalid body', { minutes: 2000 }],
  ])('answers 400 to %s', async (_, payload) => {
    const res = await post(payload)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid-body' })
  })

  it('answers 503, not 401, when the server cannot verify at all', async () => {
    vi.mocked(report.verifyDayReport).mockRejectedValueOnce(new Error('no Ed25519 in this runtime'))
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('300')
    expect(await res.json()).toEqual({ error: 'server-error' })
  })
})
