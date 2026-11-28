/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_SOLANA_RPC_URL?: string
  readonly VITE_USDC_MINT?: string
  readonly VITE_UNPLUGD_PROGRAM_ID?: string
}
