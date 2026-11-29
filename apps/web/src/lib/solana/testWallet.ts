// A test wallet built into the app, for devnet only: its key lives in this
// browser's storage and it signs on the spot, so players and testers need no
// wallet app (no Phantom popups, no app switching). It registers through the
// Wallet Standard events, like any wallet, so every screen and transaction
// works with it unchanged. Never for real money: the key is not protected.
import {
  createKeyPairFromPrivateKeyBytes,
  getAddressFromPublicKey,
  getTransactionDecoder,
  getTransactionEncoder,
  signBytes,
  signTransaction,
} from '@solana/kit'
import { SOLANA_CHAIN } from './config'

export const TEST_WALLET_NAME = 'unplugd test wallet (devnet)'
const SEED_KEY = 'unplugd-test-wallet-seed'
const FEATURES = ['solana:signMessage', 'solana:signTransaction'] as const
const ICON =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#c6f432"/>' +
      '<path d="M16 8v8M11 11.5a7 7 0 1 0 10 0" fill="none" stroke="#1d1b2c" stroke-width="2.6" stroke-linecap="round"/></svg>',
  )

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], (h) => Number.parseInt(h, 16))

/** The seed from storage, or a new one (saved). Storage blocked: a key for this page load only. */
function seed(): Uint8Array {
  try {
    const saved = localStorage.getItem(SEED_KEY)
    if (saved?.length === 64) return fromHex(saved)
    const fresh = crypto.getRandomValues(new Uint8Array(32))
    localStorage.setItem(SEED_KEY, hex(fresh))
    return fresh
  } catch {
    return crypto.getRandomValues(new Uint8Array(32))
  }
}

async function loadKey() {
  const keyPair = await createKeyPairFromPrivateKeyBytes(seed())
  const address = await getAddressFromPublicKey(keyPair.publicKey)
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey))
  return { keyPair, address, publicKey }
}

type Listener = (change: { accounts: readonly unknown[] }) => void

function createWallet() {
  const key = loadKey()
  const listeners = new Set<Listener>()
  let accounts: readonly unknown[] = []
  const setAccounts = (next: readonly unknown[]) => {
    accounts = next
    for (const listener of listeners) listener({ accounts })
  }
  const chains = [SOLANA_CHAIN] as const

  return {
    version: '1.0.0' as const,
    name: TEST_WALLET_NAME,
    icon: ICON,
    chains,
    get accounts() {
      return accounts
    },
    features: {
      'standard:connect': {
        version: '1.0.0',
        connect: async () => {
          const { address, publicKey } = await key
          setAccounts([{ address, publicKey, chains, features: FEATURES }])
          return { accounts }
        },
      },
      'standard:disconnect': { version: '1.0.0', disconnect: async () => setAccounts([]) },
      'standard:events': {
        version: '1.0.0',
        on: (_event: 'change', listener: Listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      },
      'solana:signMessage': {
        version: '1.0.0',
        signMessage: async (...inputs: { message: Uint8Array }[]) => {
          const { keyPair } = await key
          return Promise.all(
            inputs.map(async ({ message }) => ({ signedMessage: message, signature: new Uint8Array(await signBytes(keyPair.privateKey, message)) })),
          )
        },
      },
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy', 0] as const,
        signTransaction: async (...inputs: { transaction: Uint8Array }[]) => {
          const { keyPair } = await key
          return Promise.all(
            inputs.map(async ({ transaction }) => {
              const signed = await signTransaction([keyPair], getTransactionDecoder().decode(transaction))
              return { signedTransaction: new Uint8Array(getTransactionEncoder().encode(signed)) }
            }),
          )
        },
      },
    },
  }
}

let registered = false

/** Adds the test wallet to the wallet list. Client only, devnet only (see config). */
export function registerTestWallet() {
  if (registered || typeof window === 'undefined') return
  registered = true
  const wallet = createWallet()
  const register = ({ register }: { register: (wallet: unknown) => void }) => register(wallet)
  // The Wallet Standard handshake: announce now, and again when the app says it is ready.
  window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: register }))
  window.addEventListener('wallet-standard:app-ready', (event) => register((event as CustomEvent).detail))
}
