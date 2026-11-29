/// <reference types="vite/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_SOLANA_RPC_URL?: string
  readonly VITE_USDC_MINT?: string
  readonly VITE_UNPLUGD_PROGRAM_ID?: string
  /** Public key of the oracle that signs report_days (T29, T45); the secret stays on the server. */
  readonly VITE_ORACLE_ADDRESS?: string
  /** The site invite links point at; production builds default to https://unplugd.pop-sites.workers.dev. */
  readonly VITE_SITE_URL?: string
}

/** The Worker's bindings (wrangler.jsonc): the game database (T38) and the oracle's secret. */
declare module 'cloudflare:workers' {
  export const env: {
    DB: import('./server/db/store').Db
    ORACLE_SECRET_KEY?: string
  }
  /** Keeps the invocation alive for `work` after the response is sent. */
  export function waitUntil(work: Promise<unknown>): void
}
