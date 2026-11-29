// The exact texts that get signed for the SOT oracle (T09). The page, the
// server and the Android app (T24) must build them byte for byte the same,
// so change them only together, and bump the version line when you do.
//
// 1. Device link, signed once by the player's wallet (Wallet Standard
//    `signMessage`): "this phone's device key reports for my wallet".
// 2. Day report, signed by the device key for every finished day. It names
//    the wallet too, so a report cannot be reused for another wallet that
//    linked the same device key.

export function deviceLinkMessage(wallet: string, device: string): string {
  return `unplugd device link v1\nwallet: ${wallet}\ndevice: ${device}`
}

export function dayReportMessage(wallet: string, challenge: string, day: number, minutes: number): string {
  return `unplugd day report v1\nwallet: ${wallet}\nchallenge: ${challenge}\nday: ${day}\nminutes: ${minutes}`
}

// 3. Session (T38), signed by the device key when the app opens the page:
//    "this page acts for my phone". The phone is the player, so this is the
//    whole login. `issued` is unix seconds; the server accepts it for 30 days.
//    Free play reports name the device itself as the wallet, with no link.
export function sessionMessage(device: string, issued: number): string {
  return `unplugd session v1\ndevice: ${device}\nissued: ${issued}`
}

// 4. Live minutes (T43), signed by the device key every few minutes: screen
//    time so far in the running day, shown to the crew. Display only.
export function liveMessage(device: string, challenge: string, day: number, minutes: number, at: number): string {
  return `unplugd live v1\ndevice: ${device}\nchallenge: ${challenge}\nday: ${day}\nminutes: ${minutes}\nat: ${at}`
}
