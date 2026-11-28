import { generateKeyPair, getAddressFromPublicKey, signBytes, type Address } from '@solana/kit'
import { beforeAll, describe, expect, it } from 'vitest'
import { dayReportMessage, deviceLinkMessage } from '../../lib/oracle/messages'
import { verifyDayReport, type DayReportBody } from './report'

interface Signer {
  address: Address
  sign: (message: string) => Promise<string>
}

async function newSigner(): Promise<Signer> {
  const { privateKey, publicKey } = await generateKeyPair()
  return {
    address: await getAddressFromPublicKey(publicKey),
    sign: async (message) =>
      Buffer.from(await signBytes(privateKey, new TextEncoder().encode(message))).toString('base64'),
  }
}

let wallet: Signer
let device: Signer
let other: Signer
let challenge: Address

beforeAll(async () => {
  ;[wallet, device, other] = await Promise.all([newSigner(), newSigner(), newSigner()])
  challenge = (await newSigner()).address
})

async function report(day = 3, minutes = 187): Promise<DayReportBody> {
  return {
    wallet: wallet.address,
    device: device.address,
    linkSignature: await wallet.sign(deviceLinkMessage(wallet.address, device.address)),
    challenge,
    day,
    minutes,
    signature: await device.sign(dayReportMessage(challenge, day, minutes)),
  }
}

describe('verifyDayReport', () => {
  it('accepts a report from a linked device and attributes it to the wallet', async () => {
    expect(await verifyDayReport(await report())).toEqual({
      ok: true,
      report: { user: wallet.address, device: device.address, challenge, day: 3, minutes: 187 },
    })
  })

  it('accepts the edges: day 0, the last day, 0 and 1440 minutes', async () => {
    for (const [day, minutes] of [[0, 0], [63, 1440]] as const) {
      expect((await verifyDayReport(await report(day, minutes))).ok).toBe(true)
    }
  })

  it('rejects minutes changed after signing', async () => {
    const body = { ...(await report()), minutes: 12 }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-report-signature' })
  })

  it('rejects a report signed by a key that is not the linked device', async () => {
    const body = { ...(await report()), signature: await other.sign(dayReportMessage(challenge, 3, 187)) }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-report-signature' })
  })

  it('rejects reporting for another wallet with your own device link', async () => {
    const body = { ...(await report()), wallet: other.address }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-link-signature' })
  })

  it('rejects a device link the wallet did not sign', async () => {
    const body = {
      ...(await report()),
      linkSignature: await other.sign(deviceLinkMessage(wallet.address, device.address)),
    }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-link-signature' })
  })

  it.each([
    ['day past the last day', { day: 64 }],
    ['negative day', { day: -1 }],
    ['fractional minutes', { minutes: 10.5 }],
    ['more minutes than a day has', { minutes: 1441 }],
    ['minutes as a string', { minutes: '187' }],
    ['a wallet that is not an address', { wallet: 'not-an-address' }],
    ['a short signature', { signature: 'AAAA' }],
  ])('rejects %s', async (_, patch) => {
    expect(await verifyDayReport({ ...(await report()), ...patch })).toEqual({ ok: false, error: 'invalid-body' })
  })

  it('rejects a body that is not an object', async () => {
    expect(await verifyDayReport(null)).toEqual({ ok: false, error: 'invalid-body' })
  })
})
