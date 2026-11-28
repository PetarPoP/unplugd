// HTTP side of `POST /api/sot/report`. Response contract for the Android
// app (T24):
//   200 { signature }    sent on-chain, the day is done
//   400 / 401 { error }  rejected for good, do not retry
//   503 { error }        keep the day queued, retry after `Retry-After` seconds
import { verifyDayReport, type VerifyResult } from './report'

/** Until T29 sends `report_day`, every verified day waits; once an hour is enough. */
const RETRY_UNAVAILABLE_S = 60 * 60
const RETRY_SERVER_ERROR_S = 5 * 60

function retryLater(error: string, seconds: number) {
  return Response.json({ error }, { status: 503, headers: { 'retry-after': String(seconds) } })
}

export async function handleReportRequest(request: Request): Promise<Response> {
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

  // Record of every verified report (who, day, minutes), until the
  // on-chain transaction becomes the record.
  console.info('[oracle] verified report', JSON.stringify(result.report))

  // T29 signs and sends `report_day` here (needs T10).
  return retryLater('report-day-unavailable', RETRY_UNAVAILABLE_S)
}
