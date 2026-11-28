// Crew invite links: `<origin>/j/<code>`. The code of an invite that is
// still being joined stays in sessionStorage, so it survives the wallet
// connect and the "Add to Home Screen" redirect back to the start screen.
const PENDING_KEY = 'unplugd-invite'

/** Full invite link on the current origin. Client only. */
export function inviteUrl(code: string): string {
  return `${window.location.origin}/j/${encodeURIComponent(code)}`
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
