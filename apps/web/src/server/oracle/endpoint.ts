// HTTP side of `POST /api/sot/report`. Response contract for the Android
// app (T24):
//   200 { stored }       the day is in the database, the app is done with it.
//                        A free challenge keeps it there (T38); a staked one
//                        goes on-chain once after the last day (T45); a report
//                        that arrives after it triggers that in the background.
//   400 / 401 { error }  rejected for good, do not retry
//   503 { error }        keep the day queued, retry after `Retry-After` seconds
import { storeFreeReport } from '../db/reports'
import type { Db } from '../db/store'
import { sendFinalReport } from './final'
import { verifyDayReport, type DayReport, type VerifyResult } from './report'
import { storeStakedReport } from './staked'

const RETRY_SERVER_ERROR_S = 5 * 60

function retryLater(error: string, seconds: number) {
  return Response.json({ error }, { status: 503, headers: { 'retry-after': String(seconds) } })
}

/** A free challenge's day goes to the database; null when the challenge is on-chain. */
async function storeIfFree(db: Db, report: DayReport): Promise<Response | null> {
  const result = await storeFreeReport(db, report, Math.floor(Date.now() / 1000))
  if (!result) return null
  if (result.ok) return Response.json({ stored: result.stored })
  if (result.reason === 'later') return retryLater(result.error, result.retryAfter)
  console.info('[reports] rejected', result.error)
  return Response.json({ error: result.error }, { status: 400 })
}

/** Runs work after the response is sent (the Worker's `waitUntil`). */
export type Defer = (work: Promise<unknown>) => void

/** A report that arrives after the last day: its final report goes on-chain after the answer; if that fails, the report is safe and Home retries it. */
function reportLate(db: Db, report: DayReport, defer: Defer) {
  defer(
    sendFinalReport(db, report.challenge, report.user).then(
      (final) => {
        if (!final.ok) console.error('[oracle] final report failed', report.challenge, report.user, final.error)
      },
      (error: unknown) => console.error('[oracle] final report crashed', report.challenge, report.user, error),
    ),
  )
}

/** A staked challenge's day: stored now, and put on-chain with the rest once its last day is over. */
async function storeStaked(db: Db, report: DayReport, defer: Defer): Promise<Response> {
  const result = await storeStakedReport(db, report)
  if (!result.ok) {
    if (result.reason === 'rejected') {
      console.info('[oracle] report rejected', result.error)
      return Response.json({ error: result.error }, { status: 400 })
    }
    if (result.retryAfter) return retryLater(result.error, result.retryAfter)
    console.error('[oracle] checking the challenge failed', result.error)
    return retryLater('chain-unavailable', RETRY_SERVER_ERROR_S)
  }
  if (result.lastDayOver) reportLate(db, report, defer)
  return Response.json({ stored: result.stored })
}

/** `db`: the game database (the Worker's binding). `defer`: the Worker's `waitUntil`. */
export async function handleReportRequest(request: Request, db: Db, defer: Defer = (work) => void work): Promise<Response> {
  const body: unknown = await request.json().catch(() => null)

  let result: VerifyResult
  try {
    result = await verifyDayReport(body)
  } catch (err) {
    // Our fault (e.g. no Ed25519 in the runtime), not the phone's: never
    // answer 401 here, or the app drops a real day.
    console.error('[oracle] verifying a report failed', err)
    return retryLater('server-error', RETRY_SERVER_ERROR_S)
  }
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.error === 'invalid-body' ? 400 : 401 })
  }

  console.info('[oracle] verified report', JSON.stringify(result.report))

  try {
    const stored = await storeIfFree(db, result.report)
    if (stored) return stored
    // A phone reporting for itself only plays free challenges; on-chain ones need the wallet link (AGENTS.md §6.4).
    if (result.report.user === result.report.device) return Response.json({ error: 'not-a-participant' }, { status: 400 })
    return await storeStaked(db, result.report, defer)
  } catch (err) {
    console.error('[reports] storing failed', err)
    return retryLater('server-error', RETRY_SERVER_ERROR_S)
  }
}
