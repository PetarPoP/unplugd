# Tasks

Every task = one branch = one PR (see [AGENTS.md](AGENTS.md)).
Start a task with `pnpm task T05`: it checks that nobody has the
task's branch yet, then creates and pushes it, so two people never work
on the same thing. `pnpm task` lists which tasks are free.

When a task is finished, update this file **in the same PR**: strike
the title and add `(done)`, put your name in Who, update the "Already
done" line, and add any new tasks the work turned up (AGENTS.md §2).

Labels: **P0** = needed for the demo, **P1** = very nice to have, **P2** = if we have time.

Already done: web app setup and all design screens
(T01, T03 and the static UI of T11–T19), multilingual support (en, hr),
light / dark / system theme, settings, 404 and error screens, game
modes list from config (T17), PWA install and offline start (T04),
desktop layout for every screen (T19), screens read data through
hooks in `src/lib/data` with loading, empty and error states (T23),
decision on where SOT comes from: TWA wrapper on Android, screenshot
check-in on iOS (README, AGENTS.md §6.5; T08 split into T08 and T24),
Solana client and wallet connection with SOL / USDC balance (T05),
no mock data anywhere: the challenge data hooks throw
`NotConnectedError` until T10 exists, and those screens show a
translated error (T27), devnet test funds step in the Settings wallet
card (T20).

## Overview

| # | Task | Branch | Priority | Depends on | Who |
| --- | --- | --- | --- | --- | --- |
| T01 | ~~Set up TanStack Start app and pnpm workspace~~ (done) | `chore/web-setup` | P0 | — | Pop |
| T02 | Set up Anchor workspace and an empty program | `chore/anchor-setup` | P0 | — | |
| T03 | ~~Design tokens, fonts, layout with bottom navigation~~ (done) | `feat/design-system` | P0 | T01 | Pop |
| T04 | ~~PWA: manifest, icons, service worker, "Add to Home Screen"~~ (done) | `feat/pwa` | P0 | T01 | Pop |
| T05 | ~~Solana client and wallet connection~~ (done) | `feat/wallet` | P0 | T01 | Ivan |
| T06 | Program: Pool, Challenge, join, vaults | `program/core` | P0 | T02 | |
| T07 | Program: report_day, settle, refund, payout with voting | `program/settlement` | P0 | T06 | |
| T08 | iOS SOT: screenshot check-in, AI reads the minutes | `feat/sot-source` | P0 | — | |
| T09 | Oracle server function (`report_day`) | `feat/oracle` | P0 | T07, T08, T24 | |
| T10 | Codama codegen and program hooks | `feat/program-client` | P0 | T05, T06 | |
| T11 | Start screen: real onboarding and wallet | `feat/screen-start` | P0 | T05 | |
| T12 | New SOT challenge: real transaction | `feat/screen-new-challenge` | P0 | T10 | |
| T13 | Home: real data | `feat/screen-home` | P0 | T10 | |
| T14 | Pool: real data and payout voting | `feat/screen-pool` | P1 | T10 | |
| T15 | Crew invite link (`/j/<code>`) | `feat/invite-link` | P1 | T12 | |
| T16 | Stats: real data | `feat/screen-stats` | P1 | T13 | |
| T17 | ~~Game modes: list from config~~ (done) | `feat/screen-modes` | P1 | — | Pop |
| T18 | SOT duel mode (challenge a friend) | `feat/sot-duel` | P2 | T07, T12 | |
| T19 | ~~Desktop layout for the other screens~~ (done) | `feat/desktop-layout` | P2 | — | Pop |
| T20 | ~~Devnet faucet step (SOL + USDC)~~ (done) | `feat/devnet-faucet` | P1 | T05 | Ivan |
| T21 | Deploy the program to devnet and the web app (Vercel / Cloudflare) | `chore/deploy` | P0 | T07, T13 | |
| T22 | Demo script and seed data (4 players, Hvar) | `chore/demo-seed` | P1 | T21 | |
| T23 | ~~Data hooks for the screens, on mock data~~ (done) | `feat/data-hooks` | P0 | — | Pop |
| T24 | Android SOT: TWA wrapper that reads `UsageStatsManager` | `feat/android-twa` | P0 | T04 | |
| T25 | Crew can dispute a reported day | `feat/crew-dispute` | P1 | T08, T09 | |
| T26 | Check wallet connection on real devices | `chore/wallet-devices` | P0 | T05 | |
| T27 | ~~Remove mock data, show an error until Solana is connected~~ (done) | `feat/no-mock-data` | P0 | T23 | Pop |

Every UI task: all new text through i18n in every language, checked in
light and dark (AGENTS.md §5).

## Details

### T02 · Set up Anchor workspace and an empty program
- `Anchor.toml` in the root, `programs/unplugd` (Anchor 1.1.x), devnet cluster.
- Tests in `tests/` (LiteSVM or Anchor test).
- `.gitignore` for `target/` and keypairs.
- Done when: `anchor build` and `anchor test` pass with one `initialize` instruction.

### T04 · PWA
- `manifest.webmanifest` (name, icons, `display: standalone`, theme colors for light and dark).
- Service worker (offline app shell).
- In-app install instructions for Android and iOS (translated).
- Done when: the Lighthouse PWA check passes and the app installs on a phone.

### T05 · Solana client and wallet connection
- `src/lib/solana/client.ts`: `@solana/kit` client with `walletSigner` and `solanaRpc` (devnet).
- `ClientProvider` in the root route, client only.
- "Connect wallet" button (Start and Settings), address and USDC balance.
- Android: Mobile Wallet Adapter. iOS: deep link to Phantom / Solflare.
- Done when: connecting works with Phantom on desktop and on an Android phone.
- Done: client in `src/lib/solana/client.ts` (env in `config.ts`), `ClientProvider`
  in `__root.tsx`, MWA registered on the client, `useWallet` / `useBalances` in
  `src/lib/solana/wallet.ts` (exported from `src/lib/data`), connect on Start,
  wallet card in Settings. Checked in the browser with a test Wallet Standard
  wallet against devnet; the real-device check is T26.

### T06 · Program: Pool, Challenge, join, vaults
- Accounts and seeds from AGENTS.md §6.3.
- Instructions: `create_pool`, `join_pool`, `create_challenge`, `join_challenge` (stake paid into `stake_vault`).
- Tests for every instruction, including errors (double join, wrong mint).

### T07 · Program: report_day, settle, refund, payout
- `report_day(day, minutes)`: oracle only, once per day per player. If over the limit, move `stake / days` to `pool_vault`.
- `settle` / `claim_refund` after the challenge ends.
- `propose_payout`, `approve_payout` (majority), `execute_payout`.
- Tests with time travel (LiteSVM clock).

### T08 · iOS SOT: screenshot check-in
The decision is made (README, AGENTS.md §6.5). What is left is the iOS path.
- Check-in screen in the PWA: upload a screenshot (`<input type="file" accept="image/*">`), show the minutes that were read, confirm.
- Server function: AI vision reads the total minutes and the date from an iOS Screen Time screenshot (and Android Digital Wellbeing, as a fallback) → JSON. The API key comes from `sec`.
- Reject screenshots it cannot read or that show the wrong day.
- Evening push reminder (Web Push works in an installed PWA from iOS 16.4).
- All text through i18n. Screenshot at 390 px, light and dark.
- **Biggest risk of the project, start right away.**

### T09 · Oracle server function
- A server function receives the daily SOT from the Android app (T24) or the iOS check-in (T08), checks it and sends `report_day` signed with the oracle key (`sec get unplugd-oracle`).
- Android reports need to be tied to the player (e.g. a key the wrapper registers once with a wallet signature), so nobody can send minutes for someone else.
- Keep a record of each report (who, day, minutes, proof) for disputes.

### T10 · Codama codegen and hooks
- `pnpm codegen`: IDL → `apps/web/src/generated/`.
- Implement the hooks in `apps/web/src/lib/data/index.ts` with on-chain data and keep their signatures: `useMyChallenge`, `usePool`, `useCrew`, `useWeek`, `useCreateChallenge` (the contract is in the comment at the top of that file).
- Read hooks may suspend while loading and throw on error; the router already shows the loading and error screens.
- Until then these hooks throw `NotConnectedError` (T27). Never put sample data back, not even temporarily in a commit.
- Add new hooks there too (e.g. `useJoinChallenge`) and tell whoever does the screen.

### T11–T19 · Screens with real data
The screens already read their data through the hooks in
`src/lib/data` (T23). Until T10 the challenge hooks throw
`NotConnectedError` (T27), so Home, Pool, Stats and Duel show the "Not
connected to the unplugd program yet" screen. The loading, empty and error states are in place. What
is left per screen: the actions that need a transaction or a new hook,
and a check on real devnet data. Screenshot at 390 px in the PR, light
and dark.
- T13 brings back the streak and balance pills in `DesktopHeader`
  (T27 removed them, because the header is shared with screens that
  must work without data).
- T15 brings back the invite row on New challenge, with the link of
  the created challenge (T27 removed it).

### T20 · Devnet faucet step
- If the user has no SOL or USDC on devnet, show how to get them (airdrop for SOL, Circle faucet for USDC).
- Done: `FundWallet` (`src/components/Faucet.tsx`) in the Settings wallet card shows when the
  wallet has under 0.05 SOL or no USDC (`missingFunds` in `src/lib/solana/faucet.ts`): links to
  faucet.solana.com and faucet.circle.com, copy address (with a select-and-copy fallback when the
  clipboard is blocked) and refresh balance.
- No in-app airdrop: the public devnet RPC answers `requestAirdrop` with HTTP 410 "The RPC faucet
  is closed on this cluster", and the Circle faucet has a captcha. For the demo (T22), fund the
  players' wallets ahead of time.

### T21 · Deploy
- Program on devnet, ID in `Anchor.toml`, `declare_id!` and env.
- Web on Vercel or Cloudflare (HTTPS is required for a PWA).
- The domain serves `/.well-known/assetlinks.json` for the Android TWA (T24), and the signed APK is linked from the site.

### T22 · Demo
- A script that creates the "Weekend on Hvar" pool, 4 players, and a few days of reports.
- Show the automatic Android path live on a phone, and the iOS check-in.
- A 3-minute presentation script.

### T24 · Android SOT: TWA wrapper
- `apps/android/`: TWA generated with Bubblewrap, pointing at the deployed PWA; `/.well-known/assetlinks.json` served by the web app.
- Kotlin: ask for "Usage access", compute SOT per local day from `UsageStatsManager.queryEvents()` as in AGENTS.md §6.5.
- Send every finished day to the oracle and catch up on missed days; tell the page the minutes through TWA `postMessage` so Home can show them.
- If Usage access is revoked, show it in the app (proposal: that day counts as over the limit).
- Signed, sideloaded APK, linked from the site and the install instructions.
- Done when: on a real Android phone, the minutes match Digital Wellbeing within a few minutes and reach the oracle.

### T25 · Crew dispute
- Crew members can flag a reported day (mainly iOS screenshots); the record from T09 shows the proof.
- Agree on the rule (e.g. majority of the crew) before building it.

### T26 · Check wallet connection on real devices
- Phantom extension on desktop Chrome: connect, balances, disconnect, reconnect after reload.
- Android Chrome over HTTPS (`pnpm preview` + tunnel, see `apps/web/README.md`): Mobile Wallet Adapter with Phantom or Solflare.
- Android inside the TWA wrapper (T24): MWA must open the wallet app and return to unplugd.
- iOS Safari: the "Open in Phantom / Solflare" links open the app in the wallet's browser and connect there.
- Fix what breaks, or write it down in the README risks.
