// The status codes are a contract with the Android app (T24): 400 / 401
// make it drop a day, 503 makes it keep the day and retry.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { handleReportRequest } from './endpoint'
import * as report from './report'
import { newSigner, signedReport } from './test-helpers'

vi.mock('./report', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./report')>()
  return { ...actual, verifyDayReport: vi.fn(actual.verifyDayReport) }
})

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

describe('POST /api/sot/report', () => {
  it('keeps a verified day queued with 503 and Retry-After until report_day is sent (T29)', async () => {
    const res = await post(body)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('3600')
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
