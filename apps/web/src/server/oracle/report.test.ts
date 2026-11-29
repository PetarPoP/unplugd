import { getProgramDerivedAddress, type Address } from '@solana/kit'
import { beforeAll, describe, expect, it } from 'vitest'
import { dayReportMessage, deviceLinkMessage } from '../../lib/oracle/messages'
import { verifyDayReport } from './report'
import { newSigner, signedReport, type TestSigner } from './test-helpers'

let wallet: TestSigner
let device: TestSigner
let other: TestSigner
let challenge: Address

beforeAll(async () => {
  ;[wallet, device, other] = await Promise.all([newSigner(), newSigner(), newSigner()])
  challenge = (await newSigner()).address
})

const report = (day?: number, minutes?: number) => signedReport(wallet, device, challenge, day, minutes)

describe('verifyDayReport', () => {
  it('accepts a report from a linked device and attributes it to the wallet', async () => {
    expect(await verifyDayReport(await report())).toEqual({
      ok: true,
      report: { user: wallet.address, device: device.address, challenge, day: 3, minutes: 187 },
    })
  })

  it('accepts a phone reporting for itself (free play) with no link', async () => {
    const self = { ...(await signedReport(device, device, challenge)), linkSignature: '' }
    expect(await verifyDayReport(self)).toEqual({
      ok: true,
      report: { user: device.address, device: device.address, challenge, day: 3, minutes: 187 },
    })
  })

  it('still needs the link when the report names another wallet', async () => {
    expect(await verifyDayReport({ ...(await report()), linkSignature: '' })).toEqual({ ok: false, error: 'invalid-body' })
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
    const signature = await other.sign(dayReportMessage(wallet.address, challenge, 3, 187))
    expect(await verifyDayReport({ ...(await report()), signature })).toEqual({
      ok: false,
      error: 'bad-report-signature',
    })
  })

  it("rejects another player's report under a wallet that linked the same device key", async () => {
    // Eve links Bob's device public key (no proof of the device key needed)
    // and sends Bob's signed report as hers.
    const [bob, eve] = [wallet, other]
    const bobsReport = await signedReport(bob, device, challenge)
    const body = {
      ...bobsReport,
      wallet: eve.address,
      linkSignature: await eve.sign(deviceLinkMessage(eve.address, device.address)),
    }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-report-signature' })
  })

  it('rejects reporting for another wallet with your own device link', async () => {
    const body = { ...(await report()), wallet: other.address }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-link-signature' })
  })

  it('rejects a device the wallet did not link, even with a valid device signature', async () => {
    const own = await signedReport(wallet, other, challenge)
    const body = { ...own, linkSignature: (await report()).linkSignature }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-link-signature' })
  })

  it('rejects a device link the wallet did not sign', async () => {
    const body = {
      ...(await report()),
      linkSignature: await other.sign(deviceLinkMessage(wallet.address, device.address)),
    }
    expect(await verifyDayReport(body)).toEqual({ ok: false, error: 'bad-link-signature' })
  })

  it('treats a wallet that cannot sign (a PDA) as a bad link, not an error', async () => {
    const [pda] = await getProgramDerivedAddress({ programAddress: challenge, seeds: ['unplugd'] })
    const body = { ...(await report()), wallet: pda }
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
