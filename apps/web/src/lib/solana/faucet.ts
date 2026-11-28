// Devnet test funds (T20). Both come from web faucets the app can only link
// to: the public devnet RPC closed `requestAirdrop` ("The RPC faucet is closed
// on this cluster"), and the Circle USDC faucet has a captcha.
import type { Balances } from './wallet'

export const SOL_FAUCET_URL = 'https://faucet.solana.com'
export const USDC_FAUCET_URL = 'https://faucet.circle.com'

/** Below 0.05 SOL a wallet may not cover fees and rent for joining a challenge. */
const LOW_SOL = 50_000_000n

/** Which test funds the wallet is missing. */
export function missingFunds(balances: Balances): { sol: boolean; usdc: boolean } {
  return { sol: balances.sol < LOW_SOL, usdc: balances.usdc === 0n }
}
