// Who is playing (T38). The phone is the player: the Android app opens the page
// with `?session=<device>.<issued>.<signature>` signed by its device key. Outside
// the app (desktop, tests) the page makes its own key, so the screens still
// work; screen time only ever comes from the phone.
import { createKeyPairFromPrivateKeyBytes, getAddressFromPublicKey, signBytes } from '@solana/kit'
import { sessionMessage } from './oracle/messages'

const SESSION_PARAM = 'session'
const SESSION_KEY = 'unplugd-session'
const BROWSER_SEED_KEY = 'unplugd-browser-device-seed'
/** Renew a browser-made session well before the server's 30 days. */
const BROWSER_SESSION_SECONDS = 7 * 24 * 60 * 60

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], (h) => Number.parseInt(h, 16))

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Without storage the page makes a new session on the next load.
  }
}

/** Who made the saved session: 'app' (the phone's key) or 'browser'. */
const SOURCE_KEY = 'unplugd-session-source'

/** The app's session from this launch's URL, kept for later pages. Call on the first render. */
export function rememberSession() {
  // The app appends its own last, after anything a tapped link carried.
  const fromUrl = new URLSearchParams(window.location.search).getAll(SESSION_PARAM).at(-1)
  if (!fromUrl) return
  write(SESSION_KEY, fromUrl)
  write(SOURCE_KEY, 'app')
}

function issuedAt(token: string): number {
  return Number(token.split('.')[1] ?? 0)
}

async function browserSession(): Promise<string> {
  let seed = read(BROWSER_SEED_KEY)
  if (seed?.length !== 64) {
    seed = hex(crypto.getRandomValues(new Uint8Array(32)))
    write(BROWSER_SEED_KEY, seed)
  }
  const keyPair = await createKeyPairFromPrivateKeyBytes(fromHex(seed))
  const device = await getAddressFromPublicKey(keyPair.publicKey)
  const issued = Math.floor(Date.now() / 1000)
  const signature = await signBytes(keyPair.privateKey, new TextEncoder().encode(sessionMessage(device, issued)))
  const token = `${device}.${issued}.${toBase64Url(new Uint8Array(signature))}`
  write(SESSION_KEY, token)
  write(SOURCE_KEY, 'browser')
  return token
}

/**
 * The session token for server calls: the phone's, else this browser's own.
 * The app's is never replaced (Chrome and the app share this storage): the app
 * renews it on every launch.
 */
export async function sessionToken(): Promise<string> {
  const saved = read(SESSION_KEY)
  if (saved && read(SOURCE_KEY) === 'app') return saved
  if (saved && Math.floor(Date.now() / 1000) - issuedAt(saved) < BROWSER_SESSION_SECONDS) return saved
  return browserSession()
}

/** The player id (the device address) of the current session, for the link page. */
export async function currentDevice(): Promise<string> {
  return (await sessionToken()).split('.')[0] ?? ''
}
