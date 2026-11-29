// Wallet hooks for the screens (T05). Re-exported from src/lib/data, so the
// screens import every hook from one place.
//
// Unlike the challenge hooks, these never suspend: the wallet state settles
// only in the browser, so they report `ready: false` / `loading: true` instead.
import { fetchMaybeToken, findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'
import { address as toAddress, getBase64Decoder, type Address } from '@solana/kit'
import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useIsWalletReady,
  useSignMessage,
  useWallets,
} from '@solana/kit-plugin-wallet/react'
import { useRequest } from '@solana/react'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { client } from './client'
import { USDC_MINT } from './config'

export type WalletOption = ReturnType<typeof useWallets>[number]

export interface WalletInfo {
  /** False on the server and while a saved wallet silently reconnects. */
  ready: boolean
  /** Connected account, or null. */
  address: Address | null
  walletName: string | null
  /** Wallets found in this browser for devnet. */
  wallets: readonly WalletOption[]
  /** Resolves when connected; rejects if the user declines. */
  connect: (wallet: WalletOption) => Promise<void>
  disconnect: () => Promise<void>
  connecting: boolean
}

const subscribeNever = () => () => {}

/** False on the server and during hydration, so the first client render matches the HTML. */
function useHydrated() {
  return useSyncExternalStore(subscribeNever, () => true, () => false)
}

export function useWallet(): WalletInfo {
  const walletReady = useIsWalletReady(client)
  const hydrated = useHydrated()
  const ready = walletReady && hydrated
  const wallets = useWallets(client)
  const connected = useConnectedWallet(client)
  const { dispatchAsync: connectAsync, isRunning: connecting } = useConnect(client)
  const { dispatchAsync: disconnectAsync } = useDisconnect(client)

  const connect = useCallback(
    async (wallet: WalletOption) => {
      try {
        await connectAsync(wallet)
      } catch (e) {
        // A newer connect (double click) superseded this one: not a failure.
        if ((e as Error).name !== 'AbortError') throw e
      }
    },
    [connectAsync],
  )
  const disconnect = useCallback(async () => {
    await disconnectAsync()
  }, [disconnectAsync])

  return {
    ready,
    address: connected ? toAddress(connected.account.address) : null,
    walletName: connected?.wallet.name ?? null,
    wallets,
    connect,
    disconnect,
    connecting,
  }
}

export interface Balances {
  /** Lamports (1 SOL = 1_000_000_000n). */
  sol: bigint
  /** USDC base units; 0n when the wallet has no USDC token account yet. */
  usdc: bigint
}

export interface BalancesResult {
  /** null while loading, when disconnected, or on error. */
  data: Balances | null
  loading: boolean
  error: Error | null
  refresh: () => void
}

/** SOL and devnet USDC of the connected wallet. */
export function useBalances(): BalancesResult {
  const account = useConnectedWallet(client)?.account.address
  const owner = useMemo(() => (account ? toAddress(account) : null), [account])
  const fetchBalances = useCallback(
    async (signal: AbortSignal): Promise<Balances> => {
      if (!owner) throw new Error('No wallet connected')
      const [ata] = await findAssociatedTokenPda({ owner, mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS })
      const [sol, token] = await Promise.all([
        client.rpc.getBalance(owner).send({ abortSignal: signal }),
        fetchMaybeToken(client.rpc, ata, { abortSignal: signal }),
      ])
      return { sol: sol.value, usdc: token.exists ? token.data.amount : 0n }
    },
    [owner],
  )
  const { data, error, status, refresh } = useRequest(owner ? fetchBalances : null)
  return {
    data: owner ? (data ?? null) : null,
    loading: status === 'fetching',
    error: error instanceof Error ? error : error ? new Error(String(error)) : null,
    refresh: () => refresh(),
  }
}

/**
 * Signs a text with the connected wallet (`solana:signMessage`) and resolves
 * with the signature in base64. Rejects if the wallet declines or cannot sign
 * messages.
 */
export function useSignText(): (text: string) => Promise<string> {
  const { dispatchAsync } = useSignMessage(client)
  return useCallback(
    async (text: string) => getBase64Decoder().decode(await dispatchAsync(new TextEncoder().encode(text))),
    [dispatchAsync],
  )
}

/** "7KQ2…9xHv" */
export function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address
}
