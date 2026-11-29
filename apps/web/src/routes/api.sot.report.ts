// Endpoint for the Android app (T24): one finished day of screen time.
// The response contract is in src/server/oracle/endpoint.ts.
import { createFileRoute } from '@tanstack/react-router'
import { env, waitUntil } from 'cloudflare:workers'
import { handleReportRequest } from '../server/oracle/endpoint'

export const Route = createFileRoute('/api/sot/report')({
  server: {
    handlers: {
      POST: ({ request }) => handleReportRequest(request, env.DB, waitUntil),
      // Any other method would fall through and render the app shell
      // (the route has no page).
      ANY: () => new Response(null, { status: 405, headers: { allow: 'POST' } }),
    },
  },
})
