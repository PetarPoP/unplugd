// Crew invite links: `<site>/j/<code>`. The code of an invite that is
// still being joined stays in sessionStorage, so it survives the wallet
// connect and the "Add to Home Screen" redirect back to the start screen.
const PENDING_KEY = 'unplugd-invite'

/**
 * The site invites point at. A build deployed elsewhere (another team
 * member's Worker) still links to the main site, which the Android app
 * opens (App Links). `pnpm dev` keeps the current origin, for phones on the LAN.
 */
const SITE_URL = import.meta.env.VITE_SITE_URL || (import.meta.env.PROD ? 'https://unplugd.pop-sites.workers.dev' : '')

/** Full invite link on the site. Client only. */
export function inviteUrl(code: string): string {
  return `${(SITE_URL || window.location.origin).replace(/\/$/, '')}/j/${encodeURIComponent(code)}`
}

/** The link without the protocol, for display. */
export function inviteLabel(code: string): string {
  return inviteUrl(code).replace(/^https?:\/\//, '')
}

export function rememberInvite(code: string) {
  sessionStorage.setItem(PENDING_KEY, code)
}

export function pendingInvite(): string | null {
  return sessionStorage.getItem(PENDING_KEY)
}

export function forgetInvite() {
  sessionStorage.removeItem(PENDING_KEY)
}
