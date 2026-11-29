// HTTP side of `POST /api/sot/report`. Response contract for the Android
// app (T24):
//   200 { signature }    sent on-chain, the day is done
//   400 / 401 { error }  rejected for good, do not retry
//   503 { error }        keep the day queued, retry after `Retry-After` seconds
//   200 { stored }       a free challenge's day is in the database (T38)
import { storeFreeReport } from '../db/reports'
import type { Db } from '../db/store'
import { verifyDayReport, type DayReport, type VerifyResult } from './report'
import { sendReportDay } from './send'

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

/** `db`: the game database (the Worker's binding); without it, every report goes on-chain. */
export async function handleReportRequest(request: Request, db?: Db): Promise<Response> {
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

  // The transaction (and its DayReported event) is the record of a sent
  // report; this line is the record of the ones that never reach the chain.
  console.info('[oracle] verified report', JSON.stringify(result.report))

  if (db) {
    try {
      const stored = await storeIfFree(db, result.report)
      if (stored) return stored
    } catch (err) {
      console.error('[reports] storing failed', err)
      return retryLater('server-error', RETRY_SERVER_ERROR_S)
    }
  }

  // A phone reporting for itself only plays free challenges; on-chain ones need the wallet link (AGENTS.md §6.4).
  if (result.report.user === result.report.device) return Response.json({ error: 'not-a-participant' }, { status: 400 })

  const sent = await sendReportDay(result.report)
  if (sent.ok) return Response.json({ signature: sent.signature })
  if (sent.reason === 'rejected') {
    console.info('[oracle] report_day rejected', sent.error)
    return Response.json({ error: sent.error }, { status: 400 })
  }
  if (sent.retryAfter) {
    // Not yet (e.g. the phone's clock is ahead of the chain's): expected, not an error.
    console.info('[oracle] report_day later', sent.error, `${sent.retryAfter} s`)
    return retryLater(sent.error, sent.retryAfter)
  }
  console.error('[oracle] sending report_day failed', sent.error)
  return retryLater('report-day-unavailable', RETRY_SERVER_ERROR_S)
}
