// Real Ed25519 keys and signed day reports for the oracle tests.
import { generateKeyPair, getAddressFromPublicKey, signBytes, type Address } from '@solana/kit'
import { dayReportMessage, deviceLinkMessage } from '../../lib/oracle/messages'
import type { DayReportBody } from './report'

export interface TestSigner {
  address: Address
  /** Base64 signature of `message`, as the app sends it. */
  sign: (message: string) => Promise<string>
}

export async function newSigner(): Promise<TestSigner> {
  const { privateKey, publicKey } = await generateKeyPair()
  return {
    address: await getAddressFromPublicKey(publicKey),
    sign: async (message) =>
      Buffer.from(await signBytes(privateKey, new TextEncoder().encode(message))).toString('base64'),
  }
}

/** A day report from `device`, linked to `wallet` by the wallet's signature. */
export async function signedReport(
  wallet: TestSigner,
  device: TestSigner,
  challenge: Address,
  day = 3,
  minutes = 187,
): Promise<DayReportBody> {
  return {
    wallet: wallet.address,
    device: device.address,
    linkSignature: await wallet.sign(deviceLinkMessage(wallet.address, device.address)),
    challenge,
    day,
    minutes,
    signature: await device.sign(dayReportMessage(wallet.address, challenge, day, minutes)),
  }
}
