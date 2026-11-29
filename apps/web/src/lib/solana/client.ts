// The one Kit client for the app (AGENTS.md §6.2), published by ClientProvider
// in the root route. It is safe to build on the server: there the wallet plugin
// stays in 'pending', its actions throw, and nothing touches the browser.
import { createClient } from '@solana/kit'
import { solanaRpc } from '@solana/kit-plugin-rpc'
import { walletSigner } from '@solana/kit-plugin-wallet'
import { RPC_URL, SOLANA_CHAIN } from './config'

export const client = createClient()
  .use(walletSigner({ chain: SOLANA_CHAIN, storageKey: 'unplugd-wallet' }))
  // v0, not the plugin's default v1: wallets (Phantom, Solflare, MWA) and
  // validators older than Agave 4 cannot handle v1 transactions yet.
  .use(solanaRpc({ rpcUrl: RPC_URL, transactionConfig: { version: 0 } }))

export type AppClient = typeof client

let mwaRegistered = false

/**
 * Registers Mobile Wallet Adapter as a Wallet Standard wallet, so Android
 * wallets (Phantom, Solflare...) show up in the same wallet list. Client only.
 * MWA itself skips iOS, desktop and non-HTTPS pages.
 */
export function registerMobileWallet() {
  if (mwaRegistered) return
  mwaRegistered = true
  void import('@solana-mobile/wallet-standard-mobile').then((mwa) =>
    mwa.registerMwa({
      appIdentity: { name: 'unplugd', uri: window.location.origin, icon: '/icons/icon-192.png' },
      authorizationCache: mwa.createDefaultAuthorizationCache(),
      chains: [SOLANA_CHAIN],
      chainSelector: mwa.createDefaultChainSelector(),
      onWalletNotFound: mwa.createDefaultWalletNotFoundHandler(),
    }),
  )
}
