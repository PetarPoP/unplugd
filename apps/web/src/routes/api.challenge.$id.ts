// The schedule of a free challenge (T38) for the Android app, which reads an
// on-chain challenge's start and days from its account instead.
import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { reportingClosesAt } from '../server/db/rules'
import { getChallenge } from '../server/db/store'

export const Route = createFileRoute('/api/challenge/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const challenge = await getChallenge(env.DB, params.id)
        if (!challenge) return Response.json({ error: 'unknown-challenge' }, { status: 404 })
        const closes = reportingClosesAt(challenge)
        return Response.json({
          start: challenge.start,
          days: challenge.days,
          daySeconds: challenge.day_seconds,
          // After the extra day nothing can be reported; the phone stops tracking it.
          settled: Math.floor(Date.now() / 1000) >= closes,
        })
      },
      ANY: () => new Response(null, { status: 405, headers: { allow: 'GET' } }),
    },
  },
})
