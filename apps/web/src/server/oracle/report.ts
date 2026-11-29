// Checks a day report sent by the Android app (T24) before the oracle
// signs `report_day` (staked) or stores the day (free play, T38). The wallet's device-link signature
// travels with every report, so the server keeps no state. Replaying a
// report changes nothing, because the program accepts each day once.
import {
  getPublicKeyFromAddress,
  isAddress,
  isSignatureBytes,
  verifySignature,
  type Address,
  type SignatureBytes,
} from '@solana/kit'
import { dayReportMessage, deviceLinkMessage } from '../../lib/oracle/messages'

/** Same limits as `MAX_DAYS` and `MINUTES_PER_DAY` in programs/unplugd/src/state.rs. */
const MAX_DAYS = 64
const MINUTES_PER_DAY = 24 * 60

/** The JSON body of `POST /api/sot/report`. Signatures are base64. */
export interface DayReportBody {
  wallet: string
  device: string
  /** The wallet's signature of `deviceLinkMessage(wallet, device)`. */
  linkSignature: string
  challenge: string
  /** 0-based day of the challenge. */
  day: number
  minutes: number
  /** The device key's signature of `dayReportMessage(wallet, challenge, day, minutes)`. */
  signature: string
}

export interface DayReport {
  user: Address
  device: Address
  challenge: Address
  day: number
  minutes: number
}

export type ReportError = 'invalid-body' | 'bad-link-signature' | 'bad-report-signature'

export type VerifyResult = { ok: true; report: DayReport } | { ok: false; error: ReportError }

const encoder = new TextEncoder()

function decodeSignature(value: unknown) {
  if (typeof value !== 'string') return null
  const bytes = new Uint8Array(Buffer.from(value, 'base64'))
  return isSignatureBytes(bytes) ? bytes : null
}

function isIntInRange(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
}

function isAddressString(value: unknown): value is Address {
  return typeof value === 'string' && isAddress(value)
}

// Throws only when the runtime cannot verify Ed25519 at all; callers turn
// that into a retry, never into "bad signature".
async function isSignedBy(signer: Address, signature: SignatureBytes, message: string) {
  const key = await getPublicKeyFromAddress(signer)
  return verifySignature(key, signature, encoder.encode(message))
}

type ParsedBody = DayReport & { linkSignature: SignatureBytes | null; signature: SignatureBytes }

function parseBody(body: unknown): ParsedBody | null {
  if (typeof body !== 'object' || body === null) return null
  const fields = body as Record<keyof DayReportBody, unknown>
  const { wallet, device, challenge, day, minutes } = fields
  // A phone reporting for itself (free play, T38) names its own key as the wallet and needs no link.
  const selfReport = wallet === device
  const linkSignature = selfReport ? null : decodeSignature(fields.linkSignature)
  const signature = decodeSignature(fields.signature)
  const valid =
    isAddressString(wallet) &&
    isAddressString(device) &&
    isAddressString(challenge) &&
    isIntInRange(day, MAX_DAYS - 1) &&
    isIntInRange(minutes, MINUTES_PER_DAY)
  if (!valid || (!selfReport && !linkSignature) || !signature) return null
  return { user: wallet, device, challenge, day, minutes, linkSignature, signature }
}

export async function verifyDayReport(body: unknown): Promise<VerifyResult> {
  const parsed = parseBody(body)
  if (!parsed) return { ok: false, error: 'invalid-body' }
  const { linkSignature, signature, ...report } = parsed

  if (linkSignature && !(await isSignedBy(report.user, linkSignature, deviceLinkMessage(report.user, report.device)))) {
    return { ok: false, error: 'bad-link-signature' }
  }
  const reportMessage = dayReportMessage(report.user, report.challenge, report.day, report.minutes)
  if (!(await isSignedBy(report.device, signature, reportMessage))) {
    return { ok: false, error: 'bad-report-signature' }
  }
  return { ok: true, report }
}
