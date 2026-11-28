// Network settings from env (AGENTS.md §6.1). The defaults match .env.example,
// so the app works on devnet without a local .env.
import { address, devnet } from '@solana/kit'

export const SOLANA_CHAIN = 'solana:devnet'

export const RPC_URL = devnet(import.meta.env.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com')

/** Circle devnet USDC. */
export const USDC_MINT = address(import.meta.env.VITE_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU')
