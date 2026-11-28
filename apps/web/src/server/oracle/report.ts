// Checks a day report sent by the Android app (T24) before the oracle
// signs `report_day`. No database: the wallet's device-link signature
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
  /** The device key's signature of `dayReportMessage(challenge, day, minutes)`. */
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

async function isSignedBy(signer: Address, signature: SignatureBytes, message: string) {
  // An address that is not a valid Ed25519 public key (e.g. a PDA) fails
  // to import; it cannot have signed anything.
  try {
    const key = await getPublicKeyFromAddress(signer)
    return await verifySignature(key, signature, encoder.encode(message))
  } catch {
    return false
  }
}

type ParsedBody = DayReport & { linkSignature: SignatureBytes; signature: SignatureBytes }

function parseBody(body: unknown): ParsedBody | null {
  if (typeof body !== 'object' || body === null) return null
  const { wallet, device, challenge, day, minutes, ...rest } = body as Record<keyof DayReportBody, unknown>
  const linkSignature = decodeSignature(rest.linkSignature)
  const signature = decodeSignature(rest.signature)
  const valid =
    isAddressString(wallet) &&
    isAddressString(device) &&
    isAddressString(challenge) &&
    isIntInRange(day, MAX_DAYS - 1) &&
    isIntInRange(minutes, MINUTES_PER_DAY)
  if (!valid || !linkSignature || !signature) return null
  return { user: wallet, device, challenge, day, minutes, linkSignature, signature }
}

export async function verifyDayReport(body: unknown): Promise<VerifyResult> {
  const parsed = parseBody(body)
  if (!parsed) return { ok: false, error: 'invalid-body' }
  const { linkSignature, signature, ...report } = parsed

  if (!(await isSignedBy(report.user, linkSignature, deviceLinkMessage(report.user, report.device)))) {
    return { ok: false, error: 'bad-link-signature' }
  }
  if (!(await isSignedBy(report.device, signature, dayReportMessage(report.challenge, report.day, report.minutes)))) {
    return { ok: false, error: 'bad-report-signature' }
  }
  return { ok: true, report }
}
