// The page's login (T38): the phone signs `sessionMessage` with its device key
// and the page sends `<device>.<issued>.<signature base64url>` with each call.
// The device address is the player id, so a valid session is all it takes.
import { getPublicKeyFromAddress, isAddress, isSignatureBytes, verifySignature, type Address } from '@solana/kit'
import { sessionMessage } from '../../lib/oracle/messages'

/** How long a session stays valid; the app makes a new one every time it opens the page. */
export const SESSION_SECONDS = 30 * 24 * 60 * 60
/** A phone clock a little ahead of the server's is fine. */
const CLOCK_SKEW_SECONDS = 5 * 60

function fromBase64Url(value: string): Uint8Array {
  return new Uint8Array(Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64'))
}

/** The player (device address) behind a session token, or null if it is not valid now. */
export async function verifySession(token: unknown, nowSec: number): Promise<Address | null> {
  if (typeof token !== 'string') return null
  const [device, issuedText, signatureText] = token.split('.')
  if (!device || !issuedText || !signatureText || !isAddress(device)) return null
  const issued = Number(issuedText)
  if (!Number.isInteger(issued) || issued > nowSec + CLOCK_SKEW_SECONDS || nowSec - issued > SESSION_SECONDS) return null
  const signature = fromBase64Url(signatureText)
  if (!isSignatureBytes(signature)) return null
  const key = await getPublicKeyFromAddress(device)
  const valid = await verifySignature(key, signature, new TextEncoder().encode(sessionMessage(device, issued)))
  return valid ? device : null
}
