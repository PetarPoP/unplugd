import { describe, expect, it } from 'vitest'
import { sessionMessage } from '../../lib/oracle/messages'
import { newSigner, type TestSigner } from '../oracle/test-helpers'
import { SESSION_SECONDS, verifySession } from './session'

const NOW = 1_800_000_000
const toBase64Url = (base64: string) => base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function token(device: TestSigner, issued: number, signer: TestSigner = device) {
  return `${device.address}.${issued}.${toBase64Url(await signer.sign(sessionMessage(device.address, issued)))}`
}

describe('verifySession', () => {
  it('accepts a session the device signed, and names the device', async () => {
    const phone = await newSigner()
    expect(await verifySession(await token(phone, NOW - 60), NOW)).toBe(phone.address)
  })

  it('rejects a session signed by another key', async () => {
    const [phone, other] = [await newSigner(), await newSigner()]
    expect(await verifySession(await token(phone, NOW, other), NOW)).toBeNull()
  })

  it('rejects an old session and one from the future', async () => {
    const phone = await newSigner()
    expect(await verifySession(await token(phone, NOW - SESSION_SECONDS - 1), NOW)).toBeNull()
    expect(await verifySession(await token(phone, NOW + 3600), NOW)).toBeNull()
  })

  it('rejects anything that is not a session', async () => {
    for (const bad of [undefined, 42, '', 'a.b.c', 'not-an-address.1800000000.AAAA']) {
      expect(await verifySession(bad, NOW)).toBeNull()
    }
  })
})
