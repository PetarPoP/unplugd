/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_SOLANA_RPC_URL?: string
  readonly VITE_USDC_MINT?: string
  readonly VITE_UNPLUGD_PROGRAM_ID?: string
  /** Public key of the oracle that signs report_day (T29); the secret stays on the server. */
  readonly VITE_ORACLE_ADDRESS?: string
  /** The site invite links point at; production builds default to https://unplugd.pop-sites.workers.dev. */
  readonly VITE_SITE_URL?: string
}
