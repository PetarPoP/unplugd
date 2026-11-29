// Live screen time from the Android app (T43); details in src/server/db/live.ts.
import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { handleLiveRequest } from '../server/db/live'

export const Route = createFileRoute('/api/sot/live')({
  server: {
    handlers: {
      POST: ({ request }) => handleLiveRequest(request, env.DB),
      ANY: () => new Response(null, { status: 405, headers: { allow: 'POST' } }),
    },
  },
})
