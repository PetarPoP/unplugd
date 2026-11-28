// Network settings from env (AGENTS.md §6.1). The defaults match .env.example,
// so the app works on devnet without a local .env.
import { address, devnet, type Address } from '@solana/kit'
import { UNPLUGD_PROGRAM_ADDRESS } from '../../generated'

export const SOLANA_CHAIN = 'solana:devnet'

export const RPC_URL = devnet(import.meta.env.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com')

/** The deployed program; `VITE_UNPLUGD_PROGRAM_ID` overrides the ID from the IDL. */
export const PROGRAM_ADDRESS: Address = import.meta.env.VITE_UNPLUGD_PROGRAM_ID
  ? address(import.meta.env.VITE_UNPLUGD_PROGRAM_ID)
  : UNPLUGD_PROGRAM_ADDRESS

/** Circle devnet USDC. */
export const USDC_MINT = address(import.meta.env.VITE_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU')
