# Tasks

Every task = one branch = one PR (see [AGENTS.md](AGENTS.md)).
Start a task with `pnpm task T05`: it checks that nobody has the
task's branch yet, then creates and pushes it, so two people never work
on the same thing. `pnpm task` lists which tasks are free.

When a task is finished, update this file **in the same PR**: strike
the title and add `(done)`, put your name in Who, update the "Already
done" line, and add any new tasks the work turned up (AGENTS.md §2).

Labels: **P0** = needed for the demo, **P1** = very nice to have, **P2** = if we have time.

Already done: web app setup and all design screens on mock data
(T01, T03 and the static UI of T11–T19), multilingual support (en, hr),
light / dark / system theme, settings, 404 and error screens, game
modes list from config (T17), PWA install and offline start (T04),
desktop layout for every screen (T19), screens read data through
hooks in `src/lib/data` with loading, empty and error states (T23).

## Overview

| # | Task | Branch | Priority | Depends on | Who |
| --- | --- | --- | --- | --- | --- |
| T01 | ~~Set up TanStack Start app and pnpm workspace~~ (done) | `chore/web-setup` | P0 | — | Pop |
| T02 | Set up Anchor workspace and an empty program | `chore/anchor-setup` | P0 | — | |
| T03 | ~~Design tokens, fonts, layout with bottom navigation~~ (done) | `feat/design-system` | P0 | T01 | Pop |
| T04 | ~~PWA: manifest, icons, service worker, "Add to Home Screen"~~ (done) | `feat/pwa` | P0 | T01 | Pop |
| T05 | Solana client and wallet connection | `feat/wallet` | P0 | T01 | |
| T06 | Program: Pool, Challenge, join, vaults | `program/core` | P0 | T02 | |
| T07 | Program: report_day, settle, refund, payout with voting | `program/settlement` | P0 | T06 | |
| T08 | Decision and prototype: how we get SOT | `feat/sot-source` | P0 | — | |
| T09 | Oracle server function (`report_day`) | `feat/oracle` | P0 | T07, T08 | |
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
| T20 | Devnet faucet step (SOL + USDC) | `feat/devnet-faucet` | P1 | T05 | |
| T21 | Deploy the program to devnet and the web app (Vercel / Cloudflare) | `chore/deploy` | P0 | T07, T13 | |
| T22 | Demo script and seed data (4 players, Hvar) | `chore/demo-seed` | P1 | T21 | |
| T23 | ~~Data hooks for the screens, on mock data~~ (done) | `feat/data-hooks` | P0 | — | Pop |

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

### T06 · Program: Pool, Challenge, join, vaults
- Accounts and seeds from AGENTS.md §6.3.
- Instructions: `create_pool`, `join_pool`, `create_challenge`, `join_challenge` (stake paid into `stake_vault`).
- Tests for every instruction, including errors (double join, wrong mint).

### T07 · Program: report_day, settle, refund, payout
- `report_day(day, minutes)`: oracle only, once per day per player. If over the limit, move `stake / days` to `pool_vault`.
- `settle` / `claim_refund` after the challenge ends.
- `propose_payout`, `approve_payout` (majority), `execute_payout`.
- Tests with time travel (LiteSVM clock).

### T08 · Decision and prototype: how we get SOT
- Compare the options from the README (screenshot + AI, automation, companion APK, crew confirms).
- Build a prototype of the chosen option: e.g. screenshot upload → AI reads the minutes → JSON.
- Result: a short decision note in the README and a working prototype.
- **This is the biggest risk of the project, start right away.**

### T09 · Oracle server function
- A server function receives the daily SOT (from T08), checks it and sends `report_day` signed with the oracle key (`sec get unplugd-oracle`).
- Keep a record of each report (who, day, minutes, proof) for disputes.

### T10 · Codama codegen and hooks
- `pnpm codegen`: IDL → `apps/web/src/generated/`.
- Implement the hooks in `apps/web/src/lib/data/index.ts` with on-chain data and keep their signatures: `useMyChallenge`, `usePool`, `useCrew`, `useWeek`, `useCreateChallenge` (the contract is in the comment at the top of that file).
- Read hooks may suspend while loading and throw on error; the router already shows the loading and error screens.
- Add new hooks there too (e.g. `useJoinChallenge`) and tell whoever does the screen.

### T11–T19 · Screens with real data
The screens already read their data through the hooks in
`src/lib/data` (T23), which return mock data until T10. The loading,
empty and error states are in place. What is left per screen: the
actions that need a transaction or a new hook, and a check on real
devnet data. Screenshot at 390 px in the PR, light and dark.

### T20 · Devnet faucet step
- If the user has no SOL or USDC on devnet, show how to get them (airdrop for SOL, Circle faucet for USDC).

### T21 · Deploy
- Program on devnet, ID in `Anchor.toml`, `declare_id!` and env.
- Web on Vercel or Cloudflare (HTTPS is required for a PWA).

### T22 · Demo
- A script that creates the "Weekend on Hvar" pool, 4 players, and a few days of reports.
- A 3-minute presentation script.
