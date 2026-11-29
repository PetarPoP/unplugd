// The status codes are a contract with the Android app (T24): 400 / 401
// make it drop a day, 503 makes it keep the day and retry.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Db } from '../db/store'
import { handleReportRequest } from './endpoint'
import * as final from './final'
import * as report from './report'
import * as staked from './staked'
import { newSigner, signedReport } from './test-helpers'

vi.mock('./report', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./report')>()
  return { ...actual, verifyDayReport: vi.fn(actual.verifyDayReport) }
})

// No chain or database in unit tests: each test says what the staked path returns.
vi.mock('./staked', () => ({ storeStakedReport: vi.fn() }))
vi.mock('./final', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./final')>()),
  sendFinalReport: vi.fn(),
}))

let body: Awaited<ReturnType<typeof signedReport>>
const db = {} as Db

beforeAll(async () => {
  const [wallet, device, challenge] = await Promise.all([newSigner(), newSigner(), newSigner()])
  body = await signedReport(wallet, device, challenge.address)
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'info').mockImplementation(() => {})
})

function post(payload: unknown, defer?: (work: Promise<unknown>) => unknown) {
  return handleReportRequest(
    new Request('http://localhost/api/sot/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    }),
    db,
    defer && ((work) => void defer(work)),
  )
}

/** The database answers "not a free challenge", so the report is a staked one. */
async function onChain() {
  const reports = await import('../db/reports')
  return vi.spyOn(reports, 'storeFreeReport').mockResolvedValue(null)
}

describe('POST /api/sot/report, free play (T40)', () => {
  it('stores a free challenge in the database and never touches the chain', async () => {
    const reports = await import('../db/reports')
    const spy = vi.spyOn(reports, 'storeFreeReport').mockResolvedValueOnce({ ok: true, stored: true })
    const res = await post(body)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ stored: true })
    expect(staked.storeStakedReport).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('rejects a self-report for a challenge that is not free: on-chain needs the wallet link', async () => {
    await onChain()
    const device = await newSigner()
    const self = { ...(await signedReport(device, device, (await newSigner()).address)), linkSignature: '' }
    const res = await post(self)
    expect(res.status).toBe(400)
    expect(staked.storeStakedReport).not.toHaveBeenCalled()
  })
})

describe('POST /api/sot/report, staked (T45)', () => {
  beforeEach(async () => {
    await onChain()
  })

  it('stores the day and answers 200: nothing is sent on-chain yet', async () => {
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: true, stored: true, lastDayOver: false })
    const res = await post(body)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ stored: true })
    expect(staked.storeStakedReport).toHaveBeenLastCalledWith(
      db,
      expect.objectContaining({ user: body.wallet, challenge: body.challenge, day: body.day, minutes: body.minutes }),
    )
    expect(final.sendFinalReport).not.toHaveBeenCalled()
  })

  it('answers 200 for a duplicate day, the first report stays', async () => {
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: true, stored: false, lastDayOver: false })
    const res = await post(body)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ stored: false })
  })

  it('sends the final report in the background when the last day is already over, and still answers 200 if it fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: true, stored: true, lastDayOver: true })
    vi.mocked(final.sendFinalReport).mockResolvedValueOnce({ ok: false, reason: 'retry', error: 'rpc down' })
    const deferred: Promise<unknown>[] = []
    const res = await post(body, (work) => deferred.push(work))
    expect(res.status).toBe(200)
    expect(final.sendFinalReport).toHaveBeenCalledWith(db, body.challenge, body.wallet)
    expect(deferred).toHaveLength(1)
    await deferred[0]
    expect(error).toHaveBeenCalledWith('[oracle] final report failed', body.challenge, body.wallet, 'rpc down')
  })

  it('does not wait for the final report before answering', async () => {
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: true, stored: true, lastDayOver: true })
    vi.mocked(final.sendFinalReport).mockReturnValueOnce(new Promise(() => {}))
    const res = await post(body, () => {})
    expect(res.status).toBe(200)
  })

  it('answers 400 when the report is rejected for good, e.g. the challenge is settled', async () => {
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: false, reason: 'rejected', error: 'ChallengeSettled' })
    const res = await post(body)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'ChallengeSettled' })
  })

  it('tells the phone when to come back for a day that is not over yet', async () => {
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: false, reason: 'later', error: 'DayNotOver', retryAfter: 120 })
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('120')
    expect(await res.json()).toEqual({ error: 'DayNotOver' })
  })

  it('keeps the day queued with 503 when the chain cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(staked.storeStakedReport).mockResolvedValueOnce({ ok: false, reason: 'later', error: 'rpc down' })
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('300')
    expect(await res.json()).toEqual({ error: 'chain-unavailable' })
  })

  it('keeps the day queued with 503 when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(staked.storeStakedReport).mockRejectedValueOnce(new Error('D1 down'))
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'server-error' })
  })
})

describe('POST /api/sot/report, bad requests', () => {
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
