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
3. Every day your screen time is compared with the limit. The Android
   app reads it on its own (see "Where SOT comes from"). unplugd is
   **Android only** for now.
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

unplugd runs on **Android** and is not in the Play Store. Install the
**unplugd APK** (linked on the site, sideloaded). It is the web app
(PWA) inside a small wrapper that can read screen time, so your days
are reported automatically.

The site also installs as a PWA ("Add to Home Screen"), but a PWA
cannot read screen time, so you can only play with the APK. iPhone is
not supported (see "Where SOT comes from").

## Architecture

```
 PWA (TanStack Start, React)
   │  @solana/kit + Wallet Standard (Phantom, Solflare, MWA on Android)
   ▼
 Solana devnet ── program `unplugd` (Anchor)
   ▲               Pool, Challenge, Participant, vaults (PDA)
   │
 Server functions (TanStack Start)
   └─ oracle: stores the daily SOT, signs `report_days` after the last day
        ▲
        │ minutes per day (automatic)
 Android APK: TWA wrapper around the PWA
 + Kotlin (UsageStatsManager)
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
anchor build        # program
anchor test         # program tests (LiteSVM)
pnpm codegen        # Codama client from the IDL (after T10)
```

The program needs the Solana CLI (Agave 3.1.x) and Anchor 1.1.2, see
[programs/unplugd/README.md](programs/unplugd/README.md).

## Open questions and risks

### 1. Where SOT comes from (decided)

A PWA **cannot** read screen time. No browser gives a web page access
to Screen Time or Digital Wellbeing data, on Android or iOS. What we
do instead, agreed with Pop: **Android only**, through the PWA in a
**TWA wrapper** (`androidbrowserhelper`), with Kotlin that reads `UsageStatsManager`
after the user grants "Usage access" once. Exact minutes, sent to the
oracle automatically.

Options we dropped:

- **iPhone.** Apple gives no app the minutes: the native Screen Time
  API only reports "threshold reached" events, and it needs Swift, a
  Mac and Apple's approval for the Family Controls entitlement, which
  can take weeks. Maybe later.
- **Screenshot check-in** (upload a screenshot of Screen Time, AI reads
  the minutes). Easy to cheat: a morning screenshot can pass as the
  whole day, and screenshots can be edited or reused.
- **iOS Shortcuts / Android automation.** iOS Shortcuts has no unlock
  or Screen Time trigger, so it cannot work there. On Android, Tasker
  or MacroDroid is hard to set up, and the APK reads the same data
  more simply.
- **Capacitor or a separate companion app.** Capacitor runs the app in
  a WebView, which fits TanStack Start badly. A separate app means two
  icons and pairing. The TWA keeps one app in real Chrome.

The data comes from outside the chain, so the backend (oracle) signs
the result. The system is **not trustless**: users must trust the
oracle. We should say so in the presentation.

### 2. Other risks

- **Cheating**: a second phone, a tablet, a laptop. SOT measures only one device.
  On Android a player can also revoke "Usage access" or uninstall the
  APK; the app should notice and the day should count as over the limit.
- **No iPhone**: crews with iPhone users cannot play together. We
  should say so in the presentation, with the reason (Apple keeps
  Screen Time data locked).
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

The app, the program and this README were written with AI assistance:
Claude Opus 5.5 for planning, architecture and the Solana program, and
Claude Sonnet for the web app, the Android wrapper and the tests. Every
change still went through the rules in [AGENTS.md](AGENTS.md): one task
per branch, review before merge, and a human merge.
