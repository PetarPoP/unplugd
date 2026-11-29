// `POST /api/sot/live` (T43): a phone's screen time so far in the running day,
// signed by its device key, so the crew sees each other live. Display only:
// results come from the day reports after each day ends.
import { getPublicKeyFromAddress, isAddress, isSignatureBytes, verifySignature } from '@solana/kit'
import { liveMessage } from '../../lib/oracle/messages'
import { getChallenge, isMember, upsertLive, type Db } from './store'

/** A measurement older than this is stale by the time it arrives; one from the future is a wrong clock. */
const MAX_AGE_S = 15 * 60
const MAX_AHEAD_S = 5 * 60

interface LiveBody {
  device: string
  challenge: string
  day: number
  minutes: number
  at: number
  signature: string
}

function parse(body: unknown): LiveBody | null {
  if (typeof body !== 'object' || body === null) return null
  const b = body as Record<keyof LiveBody, unknown>
  const ints = [b.day, b.minutes, b.at].every((v) => Number.isInteger(v) && (v as number) >= 0)
  const ok = typeof b.device === 'string' && isAddress(b.device) && typeof b.challenge === 'string' && typeof b.signature === 'string'
  return ints && ok && (b.minutes as number) <= 1440 ? (b as LiveBody) : null
}

async function signedByDevice(body: LiveBody): Promise<boolean> {
  const signature = new Uint8Array(Buffer.from(body.signature, 'base64'))
  if (!isSignatureBytes(signature)) return false
  const key = await getPublicKeyFromAddress(body.device as Parameters<typeof getPublicKeyFromAddress>[0])
  const message = liveMessage(body.device, body.challenge, body.day, body.minutes, body.at)
  return verifySignature(key, signature, new TextEncoder().encode(message))
}

const answer = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status })

export async function handleLiveRequest(request: Request, db: Db, now = Math.floor(Date.now() / 1000)): Promise<Response> {
  const body = parse(await request.json().catch(() => null))
  if (!body) return answer(400, 'invalid-body')
  if (body.at < now - MAX_AGE_S || body.at > now + MAX_AHEAD_S) return answer(400, 'stale')
  if (!(await signedByDevice(body))) return answer(401, 'bad-signature')
  const challenge = await getChallenge(db, body.challenge)
  if (!challenge || !(await isMember(db, challenge.id, body.device))) return answer(400, 'not-a-participant')
  // The minutes must belong to the day running at `at`.
  const day = Math.floor((body.at - challenge.start) / challenge.day_seconds)
  if (day !== body.day || day < 0 || day >= challenge.days) return answer(400, 'wrong-day')
  await upsertLive(db, { challenge_id: challenge.id, player_id: body.device, day, minutes: body.minutes, updated_at: body.at })
  return answer(200)
}
