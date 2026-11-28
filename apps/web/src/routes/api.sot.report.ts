// Endpoint for the Android app (T24): one finished day of screen time.
// Response contract for the app:
//   200 { signature }  sent on-chain, the day is done
//   400 / 401 { error } rejected for good, do not retry
//   503 { error }      try again later (keep the day queued)
import { createFileRoute } from '@tanstack/react-router'
import { verifyDayReport } from '../server/oracle/report'

export const Route = createFileRoute('/api/sot/report')({
  server: {
    handlers: {
      // Without this, a GET renders the app shell (the route has no page).
      GET: () => new Response(null, { status: 405, headers: { allow: 'POST' } }),
      POST: async ({ request }) => {
        const body: unknown = await request.json().catch(() => null)
        const result = await verifyDayReport(body)
        if (!result.ok) {
          return Response.json({ error: result.error }, { status: result.error === 'invalid-body' ? 400 : 401 })
        }

        // Record of every verified report (who, day, minutes), until the
        // on-chain transaction becomes the record.
        console.info('[oracle] verified report', JSON.stringify(result.report))

        // T29 signs and sends `report_day` here (needs T07 and T10). Until
        // then the app keeps the day and retries.
        return Response.json({ error: 'report-day-unavailable' }, { status: 503 })
      },
    },
  },
})
