# unplugd

**Stake it. Put the phone down. Go out with your crew.**

unplugd is a web app (PWA) where you stake money as a promise not to
overuse your phone. You set a daily limit. If you go over it, part of
your stake goes into a shared pool with your friends. The crew uses the
pool to pay for a trip or a night out, for example a weekend on Hvar.

If you stay under the limit, you get your money back. If you don't,
you're buying.

## How it works (SOT mode)

SOT (*screen-on time*) is the only mode for now.

1. Create a challenge: a **daily limit** (e.g. 3 h), a **stake** (e.g.
   50 USDC), a **duration** (e.g. 14 days) and **what you are saving
   for** (e.g. "Weekend on Hvar").
2. The stake is locked in escrow on Solana. Play alone (**Solo**) or
   invite the crew with a link (**Crew**, e.g. `unplugd.app/j/7KQ2-HVR`).
3. Every day your screen time is compared with the limit. On Android
   the app reads it on its own; on iOS you do a quick evening check-in
   with a screenshot (see "Where SOT comes from").
   - Under the limit: nothing happens, your streak grows.
   - Over the limit: you lose `stake / days` (50 / 14 = 3.57 USDC),
     and that amount goes to the pool.
4. At the end of the challenge you get back what you did not lose.
5. When the pool reaches its goal, the crew votes to approve the payout
   for the outing.

Example from the design: 4 players, 14 days, the pool is at 185 of 600
USDC. Marko was over the limit on 6 days and paid in 64.30 USDC.

### Screens (see `design/` and `apps/web`)

Start · Home (time left today, crew today, pool) · New SOT challenge ·
Pool · Game modes · Stats · Challenge a friend (1 on 1 duel) · Desktop
home · Settings (language, theme).

The app is multilingual (English and Croatian for now) and has light,
dark and system themes.

### Game modes

- **SOT** (active): daily limit and stake, solo or with the crew.
- **SOT duel**: same limit for both players, 1 on 1, the loser pays
  into the pool.
- More modes later (the design has empty slots for them).

## Why web3

- The money is not held by the app or by a person, but by a program on
  Solana (escrow). The payout rules are public and the same for everyone.
- The pool is the crew's shared account. A payout needs a majority vote.
- Solana has low fees and fast transactions, and USDC is stable, so the
  stake does not move with crypto prices.

For the hackathon everything runs on **devnet** with test USDC.

## Install (for users)

unplugd is not in the Play Store or the App Store. It installs as a
**PWA**: open the site in the browser, then "Add to Home Screen"
(Chrome on Android, Safari on iOS).

On Android, install the **unplugd APK** instead (linked on the site,
sideloaded). It is the same app inside a small wrapper that can read
screen time, so your days are reported automatically.

## Architecture

```
 PWA (TanStack Start, React)
   │  @solana/kit + Wallet Standard (Phantom, Solflare, MWA on Android)
   ▼
 Solana devnet ── program `unplugd` (Anchor)
   ▲               Pool, Challenge, Participant, vaults (PDA)
   │
 Server functions (TanStack Start)
   └─ oracle: receives the daily SOT, signs `report_day`
        ▲                              ▲
        │ minutes (automatic)          │ screenshot (check-in)
 Android APK: TWA wrapper          iOS: the PWA itself,
 around the PWA + Kotlin           AI reads the minutes
 (UsageStatsManager)
```

Conventions are in [AGENTS.md](AGENTS.md), tasks in
[TASKS.md](TASKS.md).

## Development

Install the **loadout** first (AGENTS.md §0):
`powershell -ExecutionPolicy Bypass -File tools\loadout\setup.ps1` on
Windows, `tools/loadout/setup.sh` on Linux and macOS.

Every task is done on its own branch. Start one with `pnpm task T05`
(it stops if someone else already took it).

```sh
pnpm install
pnpm task           # list tasks and who is on them
pnpm dev            # web app on http://localhost:3000
pnpm typecheck
anchor build        # program (after T02)
anchor test         # program tests (after T02)
pnpm codegen        # Codama client from the IDL (after T10)
```

## Open questions and risks

### 1. Where SOT comes from (decided)

A PWA **cannot** read screen time. No browser gives a web page access
to Screen Time or Digital Wellbeing data, on Android or iOS. What we
do instead, agreed with Pop:

| Platform | How | Accuracy |
| --- | --- | --- |
| **Android** | The PWA in a **TWA wrapper** (Bubblewrap), with Kotlin that reads `UsageStatsManager` after the user grants "Usage access" once. Sent to the oracle every evening. | exact minutes, automatic |
| **iOS** | **Daily check-in** in the PWA: upload a screenshot of Screen Time, AI reads the minutes, the crew can dispute the day. Push reminder in the evening. | exact minutes, manual |

Options we dropped:

- **Native iOS app (Screen Time API).** Apple never gives the app the
  minutes, only "threshold reached" events. It needs Swift, a Mac and
  Apple's approval for the Family Controls entitlement, which can take
  weeks. Later, maybe.
- **iOS Shortcuts / Android automation.** iOS Shortcuts has no unlock
  or Screen Time trigger, so it cannot work there. On Android, Tasker
  or MacroDroid is hard to set up, and the APK reads the same data
  more simply.
- **Capacitor or a separate companion app.** Capacitor runs the app in
  a WebView, which fits TanStack Start badly. A separate app means two
  icons and pairing. The TWA keeps one app in real Chrome.

Either way the data comes from outside the chain, so the backend
(oracle) signs the result. The system is **not trustless**: users must
trust the oracle. We should say so in the presentation.

Pitch line: *"Automatic on Android. On iOS, Apple keeps the data
locked, so it is a 10-second evening check-in with your crew."*

### 2. Other risks

- **Cheating**: a second phone, a tablet, a laptop. SOT measures only one device.
  On Android a player can also revoke "Usage access" or uninstall the
  APK; the app should notice and the day should count as over the limit.
  On iOS a screenshot can be edited, which is why the crew can dispute.
- **Wallet on iOS**: Mobile Wallet Adapter works only on Android. On
  iOS the PWA has to open Phantom / Solflare with a deep link, which is
  a worse experience. An embedded wallet (e.g. Privy) is an
  alternative, but it is one more dependency.
- **Friends without crypto**: they need a wallet and USDC. On devnet,
  add a simple "get test USDC" step.
- **Time zones**: what is a "day"? We suggest the player's local
  midnight, saved when the challenge starts.
- **Legal**: with real money this can look like gambling or holding
  other people's money. That is why we stay on devnet.
- **Pool payout**: who receives the money for the trip? Proposal: a
  majority of members approves the recipient address (the organizer).
- **Empty pool**: if everyone stays under the limit, there is no money
  for the trip. That is a success, not a bug, but the UI should show it nicely.

## License

TBD.
