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
decision on where SOT comes from: Android only, through the TWA wrapper
(T24); no iOS and no screenshot check-in, so T08 and T25 are dropped
(README, AGENTS.md §6.5),
Solana client and wallet connection with SOL / USDC balance (T05),
no mock data anywhere: the challenge data hooks throw
`NotConnectedError` until T10 exists, and those screens show a
translated error (T27), devnet test funds step in the Settings wallet
card (T20), motion: route transitions, staggered entrances, count-up
numbers, sliding switches and nav indicator, all off under reduced
motion (T28), crew invite link `/j/<code>` that connects the wallet and
joins on its own, and the invite link after creating a crew challenge
(T15; it shows the error until T10 brings the program client), Anchor
1.1 workspace with LiteSVM tests (T02), program accounts and
`create_pool`, `join_pool`, `create_challenge`, `join_challenge` with
tests (T06), Start onboarding: intro, install step on Android, wallet
connect, devnet test funds, then Home or the pending invite; returning
users skip it (T11), oracle endpoint `POST /api/sot/report` that checks
the wallet's device link and the device's signature on each day report,
then logs it; sending `report_day` follows in T29 (T09), the rest of the
program: `report_day`, `settle`, `claim_refund` and payout voting, with
tests (T07), `DayReported` event (user, day, minutes, loss) on every
report (T30), Android app in `apps/android/`: opens the PWA (TWA), reads
screen time from `UsageStatsManager` and sends each finished day to the
oracle, checked on a real phone (T24), the oracle signs and sends
`report_day` for each verified report (T29), `/link-device` where the
wallet links the phone, and the deep link that tells the app about a
joined challenge (T31), a day length per challenge (2 min to 24 h) so a
whole challenge fits in a demo, read by the web app, the oracle, the
demo script and the Android app, which also reports right after each
day ends (T33), New challenge sends the real transaction with a pool
target and a real / 10-minute demo day choice, and checks the form
against the program's rules before the wallet opens (T12), the web
app live on Cloudflare Workers at https://unplugd.pop-sites.workers.dev
(T21, web part), Home shows
the countdown to day 1, the minutes left while it runs, and after the
last day the refund with a Claim button (`settle` + `claim_refund`);
the desktop header shows the streak and balance again (T13), Pool shows
the real pool (goal, collected, paid out) and lets the crew propose,
vote on and pay out payouts (T14), Stats shows the challenge day by
day with the minutes from the oracle's `DayReported` events (T16).
Free play lives in the database without a wallet (T40); challenges can be
switched, the crew invited anytime and a finished challenge played again
(T42); the crew sees each other's minutes live, players have nicknames,
and a challenge has a name instead of a pool target (T43). A finished
challenge shows the results, and Pool where the money came from (T46).
Crew members duel once a day, by screen time (T44) or in a wiki race of
3, 5 or 10 minutes through Wikipedia, checked click by click on the server
(T47, T53); stickers are dropped.
Staked days are stored in the database and go on-chain once per player after
the last day (`report_days`); Home and Stats show the stored days meanwhile,
and a claim waits for the final reports (T45). The phones send live minutes
every 3 minutes while the screen is on, and Home mutes old ones (T52).

## Overview

| # | Task | Branch | Priority | Depends on | Who |
| --- | --- | --- | --- | --- | --- |
| T01 | ~~Set up TanStack Start app and pnpm workspace~~ (done) | `chore/web-setup` | P0 | — | Pop |
| T02 | ~~Set up Anchor workspace and an empty program~~ (done) | `chore/anchor-setup` | P0 | — | punff |
| T03 | ~~Design tokens, fonts, layout with bottom navigation~~ (done) | `feat/design-system` | P0 | T01 | Pop |
| T04 | ~~PWA: manifest, icons, service worker, "Add to Home Screen"~~ (done) | `feat/pwa` | P0 | T01 | Pop |
| T05 | ~~Solana client and wallet connection~~ (done) | `feat/wallet` | P0 | T01 | Ivan |
| T06 | ~~Program: Pool, Challenge, join, vaults~~ (done) | `program/core` | P0 | T02 | punff |
| T07 | ~~Program: report_day, settle, refund, payout with voting~~ (done) | `program/settlement` | P0 | T06 | punff |
| T08 | ~~iOS SOT: screenshot check-in, AI reads the minutes~~ (dropped) | `feat/sot-source` | — | — | |
| T09 | ~~Oracle endpoint for day reports~~ (done) | `feat/oracle` | P0 | — | TPeran |
| T10 | ~~Codama codegen and program hooks~~ (done) | `feat/program-client` | P0 | T05, T06 | Ivan |
| T11 | ~~Start screen: real onboarding and wallet~~ (done) | `feat/screen-start` | P0 | T05 | Pop |
| T12 | ~~New SOT challenge: real transaction~~ (done) | `feat/screen-new-challenge` | P0 | T10 | Pop |
| T13 | ~~Home: real data~~ (done) | `feat/screen-home` | P0 | T10 | Pop |
| T14 | ~~Pool: real data and payout voting~~ (done) | `feat/screen-pool` | P1 | T10 | Pop |
| T15 | ~~Crew invite link (`/j/<code>`)~~ (done) | `feat/invite-link` | P1 | T12 | Pop |
| T16 | ~~Stats: real data~~ (done) | `feat/screen-stats` | P1 | T13 | Pop |
| T17 | ~~Game modes: list from config~~ (done) | `feat/screen-modes` | P1 | — | Pop |
| T18 | ~~SOT duel mode (challenge a friend, stickers at stake)~~ (dropped) | `feat/sot-duel` | - | - | |
| T19 | ~~Desktop layout for the other screens~~ (done) | `feat/desktop-layout` | P2 | — | Pop |
| T20 | ~~Devnet faucet step (SOL + USDC)~~ (done) | `feat/devnet-faucet` | P1 | T05 | Ivan |
| T21 | Deploy the program to devnet and the web app (Vercel / Cloudflare) | `chore/deploy` | P0 | T07, T13, T29 | |
| T22 | Demo script and seed data (4 players, Hvar) | `chore/demo-seed` | P1 | T21 | |
| T23 | ~~Data hooks for the screens, on mock data~~ (done) | `feat/data-hooks` | P0 | — | Pop |
| T24 | ~~Android SOT: TWA wrapper that reads `UsageStatsManager`~~ (done) | `feat/android-twa` | P0 | T04 | punff |
| T25 | ~~Crew can dispute a reported day~~ (dropped) | `feat/crew-dispute` | — | — | |
| T26 | ~~Check wallet connection on real devices~~ (dropped) | `chore/wallet-devices` | — | — | |
| T27 | ~~Remove mock data, show an error until Solana is connected~~ (done) | `feat/no-mock-data` | P0 | T23 | Pop |
| T28 | ~~Motion: transitions, entrances, count-ups, press feedback~~ (done) | `feat/motion` | P1 | T27 | Pop |
| T29 | ~~Oracle: sign and send `report_day`~~ (done) | `feat/oracle-send` | P0 | T07, T09, T10 | punff |
| T30 | ~~Program: `DayReported` event in `report_day`~~ (done) | `program/report-event` | P1 | T07 | punff |
| T31 | ~~Link the phone from the web app (`/link-device`, deep links)~~ (done) | `feat/link-device` | P0 | T24 | punff |
| T32 | Today's minutes from the phone on Home (`leftTodayMin`) | `feat/today-minutes` | P1 | T24, T13 | Pop |
| T33 | ~~Program: day length per challenge (short demo days)~~ (done) | `program/day-length` | P0 | T07 | punff |
| T34 | ~~Program: sticker album, packs and sticker matches~~ (dropped) | `program/stickers` | - | - | |
| T35 | Local end-to-end run: test validator, dev wallet, phone simulator | `chore/local-e2e` | P0 | T33 | |
| T36 | ~~Sličice: album screen and pack opening~~ (dropped) | `feat/sticker-album` | - | - | |
| T37 | ~~Sticker games: šareno-jednako, pole-cijele, bliža~~ (dropped) | `feat/sticker-games` | - | - | |
| T38 | Free play: a challenge with a stake of 0 (web part done, program change pending) | `feat/free-play` | P1 | T12 | Pop |
| T39 | Site links open the Android app (App Links; written, phone check pending) | `feat/app-links` | P1 | T24, T21 | Pop |
| T40 | ~~Database for everything but money; free play without a wallet~~ (done) | `feat/db-backend` | P0 | T38 | punff |
| T41 | Staked challenges: settle on-chain once at the end (no per-day `report_day`) | `program/settle-once` | P1 | T40 | |
| T42 | ~~Switch challenges, invite anytime, play again with the same crew~~ (done) | `feat/crew-flow` | P0 | T40 | punff |
| T43 | ~~Live crew minutes, nicknames, no pool target~~ (done) | `feat/live-crew` | P0 | T42 | punff |
| T44 | ~~Daily 1v1 for a sticker (once per pair per day, accept / decline, fewer minutes wins)~~ (done) | `feat/daily-duels` | P0 | T43 | punff |
| T45 | ~~Money moves once: staked losses are counted in the database daily and paid out in one transaction per player at the end (replaces T41)~~ (done). Not included: money for 1v1 duels, see T51 | `program/settle-once`, `feat/settle-once-oracle` | P1 | T44 | punff |
| T46 | ~~Finished-challenge results and where the pool money came from~~ (done) | `feat/pool-ledger` | P0 | T43 | punff |
| T47 | ~~Wiki race: a second 1v1 game next to screen time, and a game registry for more~~ (done) | `feat/wiki-race` | P0 | T44 | Pop |
| T48 | Optional daily crew game: whoever joins for the day, only the one with the most minutes loses | `feat/crew-game` | P2 | T44 | |
| T49 | Cron backstop for final reports (Cloudflare cron trigger): finalize every staked challenge that is over, so the reports do not depend on someone opening the app | `feat/final-reports-cron` | P1 | T45 | |
| T50 | Program: `settle` oracle-only until `settleAfter` + a grace period, so nobody can settle before the final reports (needs a redeploy; today only the app's claim waits) | `program/settle-grace` | P1 | T45 | |
| T51 | Duel stakes in money (staked challenges only): the sender sets an amount, the loser pays it into the crew pool at the end (program change + redeploy) | `feat/duel-stakes` | P1 | T45, T53 | |
| T52 | ~~Live crew minutes every few minutes, not every 15+~~ (done) | `fix/live-often` | P0 | T43 | punff |
| T53 | ~~Wiki race length (3, 5 or 10 min) and no more stickers~~ (done) | `feat/wiki-race-length` | P1 | T47 | Pop |

Every UI task: all new text through i18n in every language, checked in
light and dark (AGENTS.md §5).

## Details

### T02 · Set up Anchor workspace and an empty program (done)
- `Anchor.toml`, `Cargo.toml` and `rust-toolchain.toml` in the root, `programs/unplugd` on Anchor 1.1.2 with one `initialize` instruction.
- LiteSVM tests in `programs/unplugd/tests/` (Anchor's default layout, so the root `tests/` folder is gone); `anchor test` runs them in-process and never deploys. The devnet ID is under `[programs.devnet]` for T21.
- Needs the Agave 3.1.x Solana CLI: Anchor 1.1 pins platform tools v1.52, which Agave 4.x cannot build with. Setup in `programs/unplugd/README.md`.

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
  wallet against devnet. The real device is checked in the demo (T22).

### T06 · Program: Pool, Challenge, join, vaults (done)
- Accounts and seeds from AGENTS.md §6.3, in `programs/unplugd/src/state.rs`; one file per instruction in `src/instructions/`.
- `create_pool(pool_id, name, goal)` makes the pool and `pool_vault` (owned by the pool PDA); the creator is the first member. `join_pool` adds a member (max 16).
- `create_challenge(args)`: pool members only; limit 1–1440 min, 1–64 days (the `reported_days` bitmap is a u64), stake ≥ days so the daily loss is at least one base unit, start not in the past. It makes `stake_vault` (owned by the challenge PDA). The creator joins with a separate `join_challenge`, like the `useCreateChallenge` hook expects.
- `join_challenge`: pool members only, until the end of day 1; pays the stake with `transfer_checked` and creates the `Participant`.
- 10 LiteSVM tests in `programs/unplugd/tests/test_core.rs`, including double join, wrong mint, non-member, full pool and joining too late.
- For T07: `Challenge.state` is `Active` until `settle`; `Pool.collected` and `Participant.lost` stay 0 until `report_day` moves money.

### T07 · Program: report_day, settle, refund, payout (done)
- `report_day(day, minutes)`: oracle only, once per finished day per player (day is 0-based). Over the limit, `stake / days` moves from `stake_vault` to `pool_vault` and adds to `Pool.collected`.
- `settle`: anyone, one day after the last day ends (the oracle's grace period). `claim_refund`: the player gets what is left; **unreported days count as over the limit** and go to the pool. `Participant.refunded` blocks a second claim; the account stays so the history stays readable.
- `Participant.lost_days` (bit d = day d over the limit; unreported days are added at `claim_refund`) gives the screens the per-day history and streak, next to `reported_days`.
- The IDL is committed at `programs/unplugd/idl/unplugd.json` for T10 (AGENTS.md §6.2).
- `propose_payout(recipient, amount)` creates `Payout` #`pool.payout_count`; `approve_payout`; `execute_payout` once more than half of the current members approved (anyone can run it). `Pool.paid_out` tracks what left the pool.
- 9 LiteSVM tests with clock warps in `programs/unplugd/tests/test_settlement.rs`; the shared setup is in `tests/common/mod.rs`.
- For T09: the oracle signs `report_day` for each player and finished day; report every day, because a missing one costs the player at the end.

### T08 · iOS SOT: screenshot check-in (dropped)
Dropped with iOS: a screenshot is easy to cheat (a morning screenshot
passes as the whole day, and screenshots can be edited or reused).
unplugd is Android only (AGENTS.md §6.5).

### T09 · Oracle endpoint (done)
- `POST /api/sot/report` (`apps/web/src/routes/api.sot.report.ts`): a server route, not a server function, so the Android app has a stable URL. The response contract for T24 is at the top of `apps/web/src/server/oracle/endpoint.ts`.
- Tied to the player without a database: the phone makes its own Ed25519 device key, the wallet signs `deviceLinkMessage` once, and every report carries that link and the device's signature of `dayReportMessage`, which names the wallet too (`apps/web/src/lib/oracle/messages.ts`). Checks in `apps/web/src/server/oracle/report.ts`, tests next to it.
- Each verified report is logged (who, day, minutes). For now it answers 503 with `Retry-After`, so the app keeps the day until T29.
- Known limits, fine for the devnet demo: a device link never expires and cannot be revoked, and the server cannot tell a phone from any other device key the player makes, so a player who wants to cheat can sign 0 minutes from a laptop. The TWA only makes the honest path automatic.

### T29 · Oracle: sign and send `report_day` (done)
- `src/server/oracle/send.ts`: reads the challenge and its pool, builds `report_day` with the generated client and signs it with the oracle key (server-only env `ORACLE_SECRET_KEY`, run with `ORACLE_SECRET_KEY=$(sec get unplugd-oracle)`, see `apps/web/README.md`). It sends with preflight and waits for confirmation (30 s).
- `endpoint.ts` answers 200 `{ signature }`; 400 `{ error }` only when the answer can never change, because the phone then drops the day and a dropped day counts as over the limit (`DayAlreadyReported`, `ChallengeSettled`, `NotOracle` for a challenge of another oracle, `not-a-participant`, `unknown-challenge`...); 503 with `Retry-After` for everything else: `DayNotOver` (checked before sending, with the seconds left; the phone's clock can run ahead), our key not matching `VITE_ORACLE_ADDRESS`, the RPC, or a confirmation timeout (safe to retry: a landed one comes back as `DayAlreadyReported`).
- The oracle key: `sec get unplugd-oracle`, address `B73t98zU5ZCe6pU5S22yBfbpFSpwtqk1N1GgKFjEWdPu` (`VITE_ORACLE_ADDRESS`). It pays each `report_day` fee, so it needs devnet SOL.
- Checked on devnet with a test challenge: the real transaction reached the program and came back as `DayNotOver` for day 0 (so the accounts and the oracle signature are right), and a user who never joined was rejected too. A 200 needs a finished day; T22's demo will show it.
- `PROGRAM_ADDRESS` moved to `src/lib/solana/config.ts`, so server code can use it without the browser wallet client.
- The transaction is the record of the report from then on: every `report_day` emits `DayReported { challenge, user, day, minutes, over_limit, loss }` (T30), which T16 can read for the minutes per day.

### T10 · Codama codegen and hooks
- `pnpm codegen`: IDL → `apps/web/src/generated/`.
- Implement the hooks in `apps/web/src/lib/data/index.ts` with on-chain data and keep their signatures: `useMyChallenge`, `usePool`, `useCrew`, `useWeek`, `useCreateChallenge` (resolves with the invite code), `useInvite(code)` and `useJoinChallenge()` (the contract is in the comment at the top of that file).
- Read hooks may suspend while loading and throw on error; the router already shows the loading and error screens.
- Until then these hooks throw `NotConnectedError` (T27). Never put sample data back, not even temporarily in a commit.
- Add new hooks there too (e.g. `useJoinChallenge`) and tell whoever does the screen.
- Done: `pnpm codegen` (`apps/web/scripts/codegen.mjs`, Codama) writes `src/generated/`. Hooks read through `src/lib/solana/game.ts` (Participant lookup by user, Suspense cache in `resource.ts`, mapping in `map.ts` with tests). The invite code is the challenge address; players are named by short address; `leftTodayMin` and weekly minutes are `null` until T32 (today, from the phone) and T29 (finished days, from `DayReported`); Home and Stats show "—". Creating a challenge is one transaction (`create_pool` + `create_challenge` + `join_challenge`, day 1 = next local midnight) and needs `VITE_ORACLE_ADDRESS`; `NewChallenge.goal` is optional until T12 adds a pool target to the form. Simulated on devnet: create_pool and create_challenge succeed. `.env` is read from the repo root (`envDir`). The public devnet RPC rate-limits heavy calls (429), so the demo needs its own RPC URL.

### T11–T19 · Screens with real data
The screens already read their data through the hooks in
`src/lib/data` (T23). Until T10 the challenge hooks throw
`NotConnectedError` (T27), so Home, Pool, Stats and Duel show the "Not
connected to the unplugd program yet" screen. The loading, empty and
error states are in place. What is left per screen: the actions that need a transaction or a new hook,
and a check on real devnet data. Screenshot at 390 px in the PR, light
and dark.
- T12 passes `VITE_ORACLE_ADDRESS` as `oracle` to `create_challenge`, so the server (T29) can report the days.
- T12 done: the form asks for the pool target and the day length (real days, or 10-minute demo days with a limit under 10 minutes), and `formProblem` (`src/lib/challengeForm.ts`, tested) checks the program's rules (name 1–40 bytes, limit, 1–64 days, stake ≥ days) before the wallet opens. Not enough USDC and no wallet show translated messages. Checked by simulating `create_pool` + `create_challenge` on devnet for both day lengths; the full send with `join_challenge` needs a funded browser wallet and was not run.
- T13 done: Home follows the challenge in time (`TodayPanel`): before day 1 a countdown, while it runs the minutes left (T32 fills them), after the last day the refund and, once the oracle's extra day is over, a Claim button that sends `settle` (if nobody has) + `claim_refund` (`useClaimRefund`). `refundOf` in `map.ts` computes the same sum as the program (tested). The desktop header shows the streak and balance again, client-only and silent when the challenge cannot be read. Challenges in the pre-T33 account layout are skipped instead of breaking Home. Checked against devnet with a read-only test wallet of the one existing participant (its challenge is old-layout, so Home shows "No challenge yet"); the four phases were checked with a local stub that is not committed. Claim was not sent: it needs a finished challenge and a wallet that signs.
- T14 done: Pool is read-only for the goal (the program has no instruction to change it) and shows what is in the pool now (collected − paid out). Payouts (`src/components/Payouts.tsx`): the newest 50 `Payout`s of the pool (one RPC call reads at most 100 accounts; PDA `["payout", pool, id]`, `findPayoutPda`) with the receiving wallet, votes against the majority (`approvalsNeeded` = more than half, like `is_majority`, tested), Vote (`approve_payout`, plus `execute_payout` in the same transaction when that vote makes the majority and the payment cannot fail, `payWithVote`) and Pay out for a payout that already has one; members propose an amount up to what is in the pool to any member's USDC account (`propose_payout`). Checked with a local stub (not committed) and a read-only test wallet; no payout was sent on devnet, because that needs a pool with money and wallets that sign.
- T16 done: Stats charts the challenge day by day instead of Monday–Sunday, which did not fit short demo days (up to 14 days: the first 14, then the last 14 ending today, `chartWindow`, tested; with the limit line). Minutes come from the oracle's `DayReported` events (T30): `loadDayReports` reads the transactions of the player's Participant account (up to 80, four at a time, stopping once every day with a result has its minutes) and `dayReportsFromTransaction` decodes the `Program data:` lines, but only those logged while the unplugd program runs in a transaction the challenge's oracle signed, since anyone can list the account and log anything (tested). The summary averages the reported days and counts days within the limit and the longest streak over the whole challenge (`toStats`, tested). The bars load behind their own Suspense and error boundary, so the stake tiles show at once and stay when the RPC rate-limits; a day never reported that counted as lost at the claim shows as over the limit. Checked with a local stub (not committed); devnet has no report events yet, so the RPC read was not run against real reports.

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
- Program on devnet: already deployed early for T10 (the T07 version, ID in `Anchor.toml`, `declare_id!` and `.env.example`; keys in `sec`, steps in `programs/unplugd/README.md`). T21 redeploys the final version.
- Web on Vercel or Cloudflare (HTTPS is required for a PWA).
- Web done (`chore/deploy`): Cloudflare Worker `unplugd` (Cloudflare Vite plugin, `apps/web/wrangler.jsonc`, `pnpm cf-deploy`), live at https://unplugd.pop-sites.workers.dev. Checked over HTTPS: all pages, the manifest and service worker (installable; Chromium reports no installability error besides incognito), offline start, `/j/<code>`, `/.well-known/assetlinks.json`, and `POST /api/sot/report` answering. Still open, so T21 stays open: (1) the Worker secret `ORACLE_SECRET_KEY` (`sec get unplugd-oracle`, only punff has it) via `wrangler secret put`; until then reports get 503 and wait on the phone; (2) a demo RPC URL (Helius) in `VITE_SOLANA_RPC_URL` and a redeploy; (3) the final program redeploy (after T34 / T38); (4) the release signing key, its fingerprint in `assetlinks.json`, the APK built with `-Punplugd.siteUrl=https://unplugd.pop-sites.workers.dev` and linked from the site.
- `chore/pop-d1`: the D1 database `unplugd` (T38's free play) now lives on Pop's Cloudflare account, next to the Worker (`database_id` in `apps/web/wrangler.jsonc`), with `0001_init.sql` applied remotely. Workers Builds only runs `wrangler deploy`, and its default token cannot edit D1, so a new migration is applied by hand (`pnpm -C apps/web db:migrate:remote`) before its PR is merged.
- `chore/workers-build`: Cloudflare Workers Builds (deploy on push to the Git repo) runs `npx wrangler deploy` in the repo root, where Wrangler found no Worker and stopped. The root `pnpm run build` now writes `.wrangler/deploy/config.json` pointing at `apps/web/dist/server/wrangler.json` (`scripts/wrangler-redirect.mjs`); checked with `wrangler deploy --dry-run` from the root. That build has no `.env`, so `VITE_ORACLE_ADDRESS` falls back to the public oracle address, like the other `VITE_*` values.
- The domain serves `/.well-known/assetlinks.json` for the Android TWA (T24), and the signed APK is linked from the site. Make one release signing key (in `sec`), sign the APK with it, add its SHA-256 fingerprint to `apps/web/public/.well-known/assetlinks.json`, and build with `-Punplugd.siteUrl=https://<domain>`; only then does the app open full screen without a URL bar. Also pass `-Punplugd.rpcUrl=<demo RPC>`: the app reads every tracked challenge account each hour, and the public devnet RPC rate-limits.

### T22 · Demo
- A script that creates the "Weekend on Hvar" pool, 4 players, and a few days of reports.
- Show the automatic Android path live on a phone.
- Before the demo, connect the wallet on that phone (Mobile Wallet Adapter inside the TWA) and fund it (T20).
- A 3-minute presentation script.

### T24 · Android SOT: TWA wrapper (done)
- `apps/android/` (Gradle, AGP 9, Kotlin, no Compose): opens the PWA through `androidbrowserhelper`'s `TwaLauncher` (Chrome when installed), the same library Bubblewrap uses. The only native screen asks for Usage access. Setup and testing in `apps/android/README.md`.
- Screen time per challenge day from `UsageStatsManager.queryEvents()` (AGENTS.md §6.5); an hourly WorkManager job signs each finished day with the Ed25519 device key and sends it to `POST /api/sot/report`, queued on 503 + `Retry-After`, dropped on 400 / 401, caught up for up to 6 days.
- The page talks to the app through deep links (`unplugd://link`, `unplugd://challenge`) instead of TWA `postMessage`: simpler, and they work in any browser. The page side is T31.
- `apps/web/public/.well-known/assetlinks.json` lists the debug key of one machine; the release key comes with T21.
- Checked on a Galaxy A54: the app opens the web app in Chrome, counts today's screen time (190 min against Digital Wellbeing's 193), and a linked test wallet's report for day 0 reached the oracle (`[oracle] verified report`, then 503 until T29). The full-screen view (no URL bar) needs the HTTPS site from T21.
- Deep links are not trusted as is: a link is kept only if the wallet's signature verifies on the phone, and a challenge's `start` and `days` are read from its account over RPC. A `bad-link-signature` answer drops the link but keeps the days; a day Android no longer has events for is not sent.
- 23 JVM tests: screen time (including screen on without a lock screen), day schedule, challenge account parsing (field by field, as in the IDL) and when a challenge is over, response handling, the device key against the RFC 8032 vector, the link check, and the signed messages against `messages.ts`.

### T31 · Link the phone from the web app (done)
- `/link-device?device=<address>` (the Android app opens it until linked): connect the wallet, sign `deviceLinkMessage(wallet, device)` with `useSignText` (Wallet Standard `signMessage`, in `src/lib/solana/wallet.ts`), then open `unplugd://link?wallet=…&signature=…` (base64 through `URLSearchParams`, so `+` stays `%2B`). Without a device it says that playing needs the Android app.
- The app opens every page with `tracked=<addresses>` (the challenges it reports), and `rejected=1` on `/link-device` after a link signature that did not check out. `src/lib/androidApp.ts` keeps that list per tab (sessionStorage: the app's Chrome shares localStorage with normal tabs, where deep links do nothing). After a join (`/j/$code`) and on Home it opens `unplugd://challenge?address=…` only for a challenge the app does not track, so a lost deep link (or a reinstalled app) is sent again on the next launch.
- After signing, "Try again" stays, in case the app did not come back.
- Checked at 390 px in light and dark, en and hr (connect step, rejected link with a test Wallet Standard wallet, outside the app); unit tests for the links and the tracked list (web), and the page the app opens (Android).

### T32 · Today's minutes on Home
- Home's "left today" needs the phone's minutes so far today; only finished days reach the chain. The app already computes them (`UsageSource.minutes`).
- One way: the app opens `/home?todayMin=<n>` and refreshes it when the page comes back to the front; or a TWA `postMessage` channel. Pick one and keep the number display-only (the oracle never trusts it).
- Web part done, waiting for the Android check before it counts as done (AGENTS.md §8): deep links, like T31: when Home opens or comes back to the front with minutes older than 2 min, the page sends `unplugd://today?from=<start of the current challenge day>` (at most once a minute, only inside the app, `src/lib/androidApp.ts`). The app counts the screen time since `from` (`UsageSource.minutes`, `from` not in the future and at most one day back; it answers with empty minutes when Android cannot tell, so the page does not ask again) and reopens `/home?…&today=<from>:<minutes>:<at>` (`webAppPath`). Home shows the limit minus those minutes for the current day only (`useMyLeftToday`), and "+n min" in red when over. The web part is tested (vitest); the Kotlin part (`MainActivity`, `WebAppPathTest`) was written without an Android SDK, so it was not built, its JVM tests were not run, and it was not tried on a phone.

### T38 · Free play (stake 0)
- Why: easier demos and trying the app without devnet USDC.
- Web (done in `feat/free-play`): the New challenge form takes a stake of 0 and says it is free play ("Start for free"); create and join send no USDC and create the wallet's USDC account in the same transaction if it has none; Home hides the balance pill, Stats shows a free-play note instead of the stake tiles, the invite shows "Free play", and a finished free challenge says there is nothing to claim. Until the program allows it, creating fails with a translated "free play is not switched on yet" message.
- Program (punff, `program/*`): `create_challenge.rs:58` requires `stake >= days` (devnet simulation: `StakeTooSmall`, 6007, for stake 0). Change it to `require!(args.stake == 0 || args.stake >= u64::from(args.days), UnplugdError::StakeTooSmall)`, add a LiteSVM test for a whole free challenge (create, join, report over the limit, settle, claim), and redeploy. `join_challenge` then moves 0 tokens (allowed by SPL Token; or skip the transfer when the stake is 0), `report_day` already skips a 0 loss, and `claim_refund` pays 0. Mark T38 done after the redeploy.

### T39 · Site links open the Android app
- Why: an invite (`/j/<code>`) shared in a chat opened the browser even with the app installed, so the player joined outside the app.
- Written in `feat/app-links`: an `autoVerify` intent filter for `https://<unplugd.siteUrl host>` (Android App Links, verified with the same `assetlinks.json` as the full-screen view), and `MainActivity` opens the tapped page with `tracked=…` (`webAppPath(page = …)`), before `/link-device` when the phone is not linked yet, so the invite is not lost. `WebAppPathTest` covers the page; `apps/android/README.md` says how to check it (`adb shell pm get-app-links app.unplugd`).
- `fix/invite-site`: invites used the page's origin, so a build deployed to another Worker (`unplugd.cakum-pakum-signaling.workers.dev`) shared links the app does not claim. Builds now link to `VITE_SITE_URL`, by default `https://unplugd.pop-sites.workers.dev`; `pnpm dev` keeps the current origin.
- Not done yet: written without a JDK or Android SDK, so it was not built, its JVM tests were not run, and it was not tried on a phone. It works only with an APK built for the HTTPS site whose signing key is in `assetlinks.json` (T21). Mark it done after a tapped invite opens the app on a real phone.

### T33 · Day length per challenge (done)
- `Challenge.day_seconds` (120 to 86 400 in whole minutes, set in `create_challenge`) replaces the fixed 24 h everywhere: day ends, the join window (end of day 1), the oracle's grace period (one day). Real challenges use 86 400.
- Why: with 24 h days nobody can see a whole challenge (create, report, settle, refund, payout) before the demo, and nobody can test it end to end. A 5-minute day shows it all in one sitting, on devnet or a local validator.
- The web app, the oracle (`send.ts`), the demo script and the Android parser (`ChallengeAccount`) read the new field. The account layout changes, so the program is redeployed and old devnet challenges stop decoding.
- Done: `day_seconds` is the last field of `Challenge` (offset 114), so the other offsets the Android app reads stay the same. `NewChallenge.daySeconds` (default 86 400); a short-day challenge starts a minute after it is created, a real one at the next local midnight (the form option comes with T12). A short day needs a limit shorter than the day, and `report_day` caps the minutes at the day length. The demo uses 10-minute days (`DEMO_DAY_SECONDS`). The Android app also runs its report job 20 s after each day ends (the hourly job stays as the catch-up). Redeployed on devnet (program extended by 100 KB, room for T34). Tests: a 3-day challenge of 5-minute days in LiteSVM, the oracle's day check, the web day math and the Android parser and windows.

### T34, T36, T37, T18 · Stickers (dropped)
Decided with Pop (T53): no stickers. A duel is won or lost, and in a
staked challenge it is for money (T51).

### T53 · Wiki race length, no more stickers (done)
- The sender picks how long a wiki race runs: 3, 5 or 10 minutes (`WIKI_LENGTHS_MIN`, default 5). The race's deadline is the end of the duel's day until both are ready; at the start it becomes the start plus the length, never past the end of the day (`deadlineAtStart`, migration `0006_wiki_race_length.sql`, `length_s`; NULL for races sent before, which keep running to the end of the day). The race page shows the length in the lobby and the time left while racing.
- Stickers are gone: no sticker count next to names, no sticker words in the duel texts; the duel lines show the game's icon. A free-play duel is only won or lost.

### T51 · Duel stakes in money (decided with Pop, not started)
- Only in staked challenges; free-play duels stay without money. When sending a duel (screen time or wiki race) the sender types an amount in USDC; the receiver sees it and accepts or declines.
- The loser owes the amount to the crew pool (pool_vault), not to the winner. They pay it themselves at the end of the challenge (a transfer they sign). So that an unpaid debt cannot be kept, `claim_refund` takes what is still owed out of the refund first.
- Needed first: duels in staked challenges at all. The server only knows devices (sessions) and a staked crew is wallets, and `players.wallet` is never written; duels reference D1 `challenges`, which are free play only; screen-time duels read D1 `day_reports`, staked days are in `chain_reports`.
- Program (smallest change, no layout change of existing accounts): a `DuelDebt` PDA `["duel_debt", challenge, user]` (owed, paid) set by the oracle with the final report, `pay_duel_debt` (user → pool_vault), and `claim_refund` taking any unpaid debt first. LiteSVM tests, IDL, `pnpm codegen`, and a redeploy with `sec get unplugd-deployer`.

### T35 · Local end-to-end run
- A script that starts `solana-test-validator` with the program and a test USDC mint, funds players, and runs the web app against it, so the whole flow works without devnet faucets.
- A dev-only test wallet (Wallet Standard, keypair in the browser) for checking the screens with several players; never in a production build.
- A phone simulator that signs the device link and the day reports like the Android app, to test the oracle without a phone.

### T25 · Crew dispute (dropped)
It was for screenshot check-ins, which are dropped with iOS.

### T26 · Check wallet connection on real devices (dropped)
Not a task of its own: the wallet is checked on the phone as part of
the demo (T22), including Mobile Wallet Adapter inside the TWA (T24).

### T40 · Database for everything but money (done)
Decided with the team: the blockchain only holds money (stakes, the pool, payouts). Players, challenges, crews and screen time live in a database, so free play needs no wallet, no SOL and no wallet popups.
- Cloudflare D1 (`unplugd`, binding `DB` in `apps/web/wrangler.jsonc`), schema in `apps/web/migrations/`: players (id = the phone's device address, nickname, linked wallet), challenges, members, day_reports. `pnpm db:migrate` (local), `pnpm cf-deploy` applies migrations on deploy.
- Login: the Android app opens every page with `session=<device>.<issued>.<signature>` signed by its device key (`sessionMessage` in `src/lib/oracle/messages.ts` and `Messages.kt`), valid 30 days (`src/server/db/session.ts`). Outside the app the page makes its own key (`src/lib/session.ts`), so screens work on desktop too; screen time only comes from the phone.
- Server functions in `src/server/db/api.ts`; the page maps the rows to the screens' types in `src/lib/db/map.ts`. The data hooks use a free challenge first, then the wallet's on-chain one. A stake of 0 creates a free challenge; invites and joining work without a wallet.
- Day reports: a phone without a wallet link reports for itself (its key as the wallet); `POST /api/sot/report` stores free challenges' days in D1 (same 200 / 400 / 503 answers), staked ones still go on-chain. The app reads a free challenge's schedule from `GET /api/challenge/<id>` (ids are base58 like addresses, so the app's checks accept them). The app opens Home directly; the link page only comes back after a failed link.
- Also fixed: `build.gradle.kts` used `java.net.URI` inline, which Gradle's Kotlin DSL resolves to the `java` extension, so the Android build on main was broken; now imported.
- Checked: end to end on the local dev server with two browsers and no wallet (create, invite, join, a phone report stored, Home streak and Stats average). 89 web tests, 32 Android JVM tests.

### T41 · Settle staked challenges once at the end
- Replace the per-day `report_day` with one oracle-signed transaction per player after the last day (lost days from the database): lost stake to the pool, the rest back. Fewer transactions, and the program no longer needs every day.

### T42 · Switch challenges, invite anytime, play again (done)
Testing on phones showed the crew flow was broken: Pool's "add people" button opened *new challenge*, the invite link was shown once right after creating, a newly created challenge could not be reached, and joining closed after day 1 (10 minutes in a demo).
- **Switcher** (`src/components/Crew.tsx`): Home's top left is the challenge's name with ▾; it opens a sheet (native `<dialog>`) with every challenge the player is in, running, starting soon and finished, with crew sizes, and *New challenge*. The pick is kept per device (`src/lib/currentChallenge.ts`); a new or joined challenge becomes the current one.
- **Invite anytime**: an invite button on Home and Pool opens a sheet with the link (copy, share). Free challenges take new players until the last day ends; days that ended before someone joined do not count against them (`freeHistory`). Staked ones keep the program's day-1 rule, and the sheet says so.
- **Play again with this crew**: a finished free challenge offers it; the new challenge gets everyone from the old one (`crewFrom`, `copyMembers`), no new invites.
- The page tells the Android app about every running challenge the player is in, not just the one on screen (one per launch).
- Free challenges hide Home's pool card (no money, nothing to save).
- Checked in the browser on the local database: two challenges, switching between them, the invite sheet, a late joiner on day 2, Pool's button opening the invite sheet; light and dark.

### T43 · Live crew minutes, nicknames, no pool target (done)
Testing on phones: nobody could see how much time the others had left, and the numbers did not update.
- **Live minutes**: every 15 minutes (WorkManager's shortest period, was 1 hour) and on each app open, the phone sends today's minutes so far for every running free challenge to `POST /api/sot/live`, signed by its device key (`liveMessage`, `src/server/db/live.ts`, table `live_minutes` in migration 0002). Display only: the day's result still comes from its report.
- Home shows each crew member's minutes left with "3 min ago", and loads them again every minute and when the page comes back, without a loading flash (`refreshResources` swaps in fresh data once it has arrived).
- **Nicknames**: asked once on Home, changed in Settings (`getMe`, `saveName`, up to 16 bytes). The crew sees them instead of addresses.
- **No pool target**: the form asks for a challenge name; the pot is whatever the crew loses. On-chain `create_pool` still wants a target above 0, so the form sends the smallest one and no screen shows it.
- Checked in the browser on the local database: the nickname prompt, a phone's signed live minutes showing on the other player's open Home within a minute, the new form; light and dark, en and hr. Tests for the live endpoint (signature, day, age, membership).

### T52 · Live crew minutes every few minutes (done)
Testing on two phones: the others' minutes on Home showed up late or not at all. The live minutes went out with the 15-minute report job, which Doze and app standby stretch to an hour or more, so they were often older than the server's 15-minute limit; a 10-minute demo day got none.
- `LiveWorker` (Android) sends only the live minutes, as a chain of one-time jobs: every 3 minutes, or a third of a short demo day, at least 1 minute. It starts on each app open and new challenge, and every report run starts it again if it stopped (a reboot). It stops when no free challenge runs or is still to start.
- Screen time only grows while the screen is on, and then Doze does not hold back short jobs; while it is off the jobs wait, but the minutes do not change. Unchanged minutes are sent again only after 10 minutes, so the server's time stays fresh without a request every 3 minutes. The report job keeps the schedules, so a live run reads neither the chain nor the site.
- Home reloads the crew every 30 s (was 60 s). Minutes older than 20 minutes are muted with "N min ago", and the crew is ranked fresh, then old, then no minutes yet (`src/lib/crewRank.ts`).
- Checked on a Samsung A54 against the deployed site with the screen on: chained runs 3 to 4 minutes apart (the phone batches jobs a little), `live … 200` whenever the minutes grew, plus a run on each app open. Tests for the send, interval and stop rules (Android) and for the ranking (web).

### T46 · Results and where the pool money came from (done)
Testing: a finished challenge did not show who lost what, and Pool did not say where its money came from. Decided with the team: the pot is not won by one person; it belongs to the crew (the on-chain pool, the crew wallet) and leaves only through a payout most of the crew approves.
- **Results** (Home, mobile and desktop): when a challenge ends, a ranking by days over; with a stake, what each player lost and gets back, and the crew wallet's balance with a link to propose a payout. It replaces *Crew today*.
- **Pool ledger**: *Where the money came from*, per player the days they went over (`Player.lostDays`, from the on-chain bitmap or the free reports) and what each day cost.
- Free play shows no money: the finished panel shows days within the limit instead of "0 USDC" and a close button, and Pool shows only *Who went over* (no pot, no payouts).
- The nickname prompt's "asked" flag is per player now (a reinstall is a new player), and the saved name is the server's.
- Checked in the browser on the local database with a finished free challenge, light and dark, en and hr. The staked view is covered by the mapping tests only: it needs devnet USDC and a phone wallet.

### T45 · Money moves once (done)
Why: one transaction and one transfer per day and player was slow, cost fees every day, and made the oracle a daily dependency. Part 1 added the program's `report_days`; part 2 (this) uses it.
- A phone's staked day report is checked against the chain, stored in D1 (`chain_reports`, first report of a day wins) and answered `200 { stored }`. After the last day the oracle sends `report_days` once per player (`final.ts`, `finalize.ts`): from a late report (in the background, `waitUntil`) and from Home through `finalizeMyChallenge`, which asks again with a growing wait (15 s up to 5 min) until the answer says `done`.
- A claim never settles before the final reports landed: `claimRefund` asks the server to finish them, and if it is not `done` it throws `ResultsPendingError` ("Results are still being recorded on-chain", en + hr). Three days after `settleAfter` it settles anyway, so a lost oracle key cannot lock stakes.
- One run stays under the free plan's 50 subrequests: 4 players per run, 10 calls per send (2 s polls, at most 8), 44 in the worst case. Players left over are done by the next call.
- During the challenge Home, Stats and the crew show the stored days (`getPendingReports`, `withPendingDays`): over the limit is lost (its daily loss shown as paid), within it won; the chain wins where it has a day.
- Not included: money for 1v1 duels (T51). Follow-ups: a cron backstop (T49) and an oracle-only `settle` until a grace period (T50).
- Checked: tests for the reports, the run's `done` and budget, concurrent callers, the claim rule, the stored-day mapping and the backoff; typecheck, build. Not yet run end to end on devnet: the first staked demo challenge on the phones is that check.

### T44 · Daily 1v1 for a sticker (done)
Decided with the team: for now a duel is decided by screen time only; Pop adds a wiki race as the second game (T47). No money in duels yet (T51).
- Once per pair per challenge day, whoever sends it (`duels` table, migration 0003, `UNIQUE(challenge_id, day, pair_key)`); a declined one still uses up the day. Only the receiver answers; a pending duel expires when its day ends.
- Fewer minutes that day wins once both day reports exist; the result is decided once, when the game is read (`resolveSotDuels`), and never changes. A draw changes nothing.
- Each duel was for one sticker, with a wins-minus-losses count next to the name; both were removed in T53.
- Home: an inbox card for duels you got (accept / decline), "waiting for Pop" for ones you sent, and today's results. The bolt button shows only when you can still duel that player today. Staked challenges have no duels yet.
- `DuelGame` (`src/lib/games/types.ts`) is a union of the games; T47 turned it into a registry (`src/lib/games/README.md`).
- Also: before the phone's first minutes, Home shows the whole limit with "no minutes yet" instead of a dash.
- Checked with two players in the browser on the local database (send, inbox, second duel refused, accept, result after both reports), light and dark, en and hr. Server tests for every rule.

### T47 · Wiki race (done)
Decided with Pop: a second 1v1 game, only as a duel inside a crew, never when starting a challenge. For a sticker like every duel at the time (stickers dropped in T53); money in duels is T51, so no program change.
- **Game registry**: every duel game is an id in `DUEL_GAMES`, its rules in `src/lib/games/<id>.ts`, its screens in `GAME_SCREENS` (`registry.tsx`) and its server side in `SERVER_GAMES` (`src/server/games/index.ts`). Screen time moved onto it without a change in behaviour. How to add a game: `src/lib/games/README.md`.
- **Race**: the sender picks English or Croatian Wikipedia; the server picks a start and target from a list of pairs a few clicks apart (`src/server/wiki/pairs.ts`) and stores them as Wikipedia titles them (migration 0005). Both press Ready, the race starts 5 s later for both, and runs until the duel's day ends.
- **Every click is checked on the server**: the link must be on the article the player is on now, from the article's own link list (`action=parse`); a click from anywhere else (a replay, a second tab) is refused, and two clicks at once cannot both land (the path is updated only from the path it had). First one to the target wins once their second is over; same second: fewer clicks; nobody there by the end of the day: a draw.
- **Viewer** (`src/components/WikiArticle.tsx`): our own page, no iframe, no address bar, no search. The HTML is sanitized (DOMPurify), images, footnotes and navigation boxes are dropped, and only links to articles in the server's link list are clickable. Every article carries the CC BY-SA attribution and a source link.
- **Screens**: timer, clicks and path while racing, the other player's click count, and a result that compares both paths with times, clicks and how often each player left the page during the race (counted from the page's visibility).
- **Wikipedia**: a User-Agent that names the app and the repo, an 8 s timeout, and articles cached in the Worker's memory (capped by size). The Cache API does nothing on `workers.dev`, so a new Worker instance fetches again; a custom domain would add the edge cache.
- A click is timed when the server stores it (after its Wikipedia fetches), so a slow answer can never finish a race after it was already decided. If the race rows cannot be written, the duel is taken back, so the pair can still duel that day.
- Second review: the server takes only links the viewer shows (`visibleLinks`: not in navigation boxes, reference lists or the other furniture the viewer drops, one shared list in `src/lib/games/wiki.ts`), so a script gets no shortcut an honest player does not see. A race is decided 3 s (`SETTLE_SLACK_S`) after the first finish or the deadline, so a finish from the same second that is still being written counts. Two players opening the same article at once share one Wikipedia fetch (the cache count no longer drifts). A duel to a crew you are not in, or on a day the challenge is not running, is refused before any Wikipedia fetch.
- Checked with two players in the browser on the local database (send in hr, accept, ready, countdown, a real race Dubrovnik → Jupiter, result on both sides), light and dark, en and hr, 390 px. Server tests on a real SQLite with the migrations: valid path, link not on the article, wrong start, replay and two clicks at once, deadline, race finish and the draw.
