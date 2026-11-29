# AGENTS.md — unplugd

Rules for everyone who works on this repo, people and AI agents (Claude
Code, Codex, Cursor...). If something here conflicts with your habits,
this document wins. The idea is in [README.md](README.md), the tasks are
in [TASKS.md](TASKS.md).

Repo: https://github.com/PetarPoP/unplugd

---

## 0. The loadout is rule number 1

Everyone works **only** with the loadout. No loadout, no work on this
repo. The loadout sets the rules, skills, hooks and helpers (`sec`,
`vfy`, `pr-wait`, `cccc`) for Claude Code, and turns off AI attribution
in commits.

Install or update it with one command from the repo root
(details in [tools/loadout/README.md](tools/loadout/README.md)):

| OS | Which loadout | Command |
| --- | --- | --- |
| **Windows** | Pop's Windows port, from this repo (`tools/loadout/windows/`) | `powershell -ExecutionPolicy Bypass -File tools\loadout\setup.ps1` |
| **Linux** (and macOS) | the regular loadout: https://github.com/omznc/loadout | `tools/loadout/setup.sh` |

- The script clones https://github.com/omznc/loadout into `~/loadout`
  (or pulls it), and on Windows adds the port from this repo before it
  runs the installer. Windows requirements: Python 3.8+, Git for
  Windows (Git Bash), optionally `jq`, `gh`, `rg`, `psutil`.
- After installing, open a new Claude Code session and check that
  `~/.claude/CLAUDE.md` has the loadout import line.
- Update: run the same command again.
- Do not change loadout rules in your own copy. Changes to the Windows
  port go through a PR to `tools/loadout/windows/`; anything else is
  agreed with Pop and changed in the loadout.

What the loadout requires, in short (details in its `CLAUDE.md`):
- no attribution to Claude / Anthropic anywhere,
- stage files by path (never `git add -A`, `git add .`, `git commit -a`),
- before a branch is done: `deslop`, then `pr-review`,
- secrets only through `sec` (never in code, a commit or a message),
- `cccc` for complexity after code changes,
- `vfy` for typecheck, check and lint,
- the `modern-web-guidance` skill once per task before UI work,
- check the real result (run the app or take a screenshot) before you say it works.

## 1. Language

- **Everything in the repo is in English**: code, comments, commit
  messages, branch names, PR titles and descriptions, docs, route paths.
- **The app is multilingual.** Every user-facing string goes through
  i18n (see §5.3) and must exist in **every** supported language
  (now `en` and `hr`). Never hardcode UI text in a component.

## 2. Git and branches

- **Every task gets its own branch.** One task from
  [TASKS.md](TASKS.md) = one branch = one PR. Names: `feat/<short>`,
  `fix/<short>`, `chore/<short>`, `docs/<short>`, `program/<short>`
  (for the Anchor program). The branch name is listed next to each task.
- **Check before you start, so two people never do the same task.**
  Always start a task with the task script, never with a plain
  `git switch -c`:
  ```sh
  pnpm task          # list tasks: free, taken (and by whom), done
  pnpm task T05      # check, then create and push the task branch
  ```
  The script fetches origin and stops if the task's branch already
  exists there or TASKS.md has a name in the Who column. If it is free,
  it updates `main`, creates the branch and **pushes it right away**,
  so the rest of the team sees the task is taken. If a task is taken,
  talk to that person; to work on it together, `git switch <branch>`.
  An AI agent must run `pnpm task` first too, and must stop and ask
  if the task is taken.
- **Update TASKS.md after every task, in the same PR.** TASKS.md must
  always show the real state of the project:
  - Mark the task done: strike the title and add `(done)`, like
    `~~Set up Anchor workspace~~ (done)` (`pnpm task` reads this), and
    put your name in **Who**.
  - Update the "Already done" line at the top.
  - If the work changed the plan, fix it: add new tasks as new rows
    (next free `T` number, branch, priority, dependencies), and update
    the details or dependencies of tasks it affects.
  - A PR without its TASKS.md update is not done (§8).
- Work **only on locally pulled branches**, in your own local clone.
  Before the PR: `git fetch origin && git rebase origin/main`.
- Do not push from cloud sessions (Claude Code on the web, cloud agents,
  GitHub Actions bots and similar). Push only from your own computer,
  with your own git identity (`user.name`, `user.email`). An agent on
  your computer may commit, but the commit is yours.
- **No AI attribution, anywhere**: no `Co-Authored-By: Claude...`, no
  "Generated with/by Claude Code", no links to AI sessions, no
  attribution HTML comments, in commits, PR bodies, comments or code.
  The loadout already turns this off (`attribution` is empty), do not
  turn it back on. Some tools append a footer on their own: after you
  write a PR body or comment, read it back and remove any footer.
- Commit messages: conventional commits (`feat: ...`, `fix: ...`,
  `chore: ...`), imperative, subject up to 50 characters, no period.
  Explain why in the body.
- Nobody pushes to `main` directly. Everything goes through a PR.
- **The author merges their own PR** (or their agent does) once every
  step of §8 is done: `vfy` and `pnpm build` pass, TASKS.md is updated
  and the PR body is clean. No approval from Pop or anyone else is
  needed. Use a merge commit, then pull `main` before the next task.
- Do not rewrite other people's history (`push --force` only on your
  own branch, and only `--force-with-lease`).

## 3. Stack

| Part | Choice |
| --- | --- |
| Web app | **TanStack Start** (React 19, file-based routing, server functions), Vite |
| Install | **PWA** (manifest + service worker), no Play Store or App Store |
| Android app | the same PWA in a **TWA** wrapper (`androidbrowserhelper`, the library Bubblewrap uses) + Kotlin that reads SOT, sideloaded APK, Android 10+ (§6.5) |
| Styling | Tailwind CSS v4, tokens from the design (see §6) |
| i18n | own small typed dictionaries, `src/lib/i18n` (no library) |
| Blockchain | **Solana devnet**, USDC (SPL token): money only (§6.6) |
| Database | **Cloudflare D1**: players, challenges, crews, screen time (§6.6) |
| On-chain program | **Anchor 1.1.x** (Rust), built with the **Agave 3.1.x** Solana CLI (Anchor 1.1 pins platform tools v1.52, which Agave 4.x cannot use) |
| JS client | **`@solana/kit`** + generated client (Codama) |
| Package manager | **pnpm** (workspace) |
| Tests | Vitest (web), LiteSVM / Anchor tests (program), Surfpool for integration |

Do not add a new framework, state library, UI kit, i18n library or
package manager without agreeing in a PR or with Pop.

## 4. Repo structure

```
unplugd/
├── apps/web/              # TanStack Start PWA
│   ├── src/routes/        # pages (file-based routing)
│   ├── src/components/
│   ├── src/lib/i18n/      # en.ts (source) + one file per language
│   ├── src/lib/data/      # data hooks the screens use (throw until T10)
│   ├── src/lib/solana/    # client setup, hooks, amount formatting
│   ├── src/generated/     # Codama client (do NOT edit by hand)
│   └── src/server/        # server functions (prefs, oracle, SOT reports)
├── apps/android/          # TWA wrapper + Kotlin SOT reader (Gradle)
├── programs/unplugd/      # Anchor program
│   ├── src/
│   └── tests/             # LiteSVM tests (`anchor test` / `cargo test`)
├── design/                # design (HTML export)
├── scripts/task.mjs       # `pnpm task`: start a task without clashes
├── tools/loadout/         # loadout setup scripts + Windows port
├── Anchor.toml  Cargo.toml  rust-toolchain.toml
├── pnpm-workspace.yaml
├── AGENTS.md  README.md  TASKS.md
```

`package.json` in the root and in `apps/web` must have the scripts
`typecheck`, `lint` and `check`, because the loadout's `vfy` runs them.

## 5. Web app conventions

### 5.1 Routes
English paths: `/` (start), `/home`, `/challenge/new`, `/pool`,
`/modes`, `/stats`, `/duel/$friendId`, `/race/$duelId` (wiki race, T47;
duel games: `src/lib/games/README.md`), `/settings`, `/j/$code` (crew
invite link), `/link-device` (the Android app links the phone to the
wallet). The 404 and error
screens are in `src/components/StatusScreens.tsx`.

### 5.2 Theme (light / dark / system)
- Colors are tokens in `src/styles.css`. Light values are in `@theme`,
  dark overrides in `.dark`. Always use token utilities (`bg-canvas`,
  `bg-card`, `text-ink`, `text-muted`, `bg-lime`...), never hex values,
  so both themes work.
- Text or icons on an accent fill (lime, lavender, avatars) use
  `text-on-accent`, which stays dark in both themes.
- The choice is saved in the `unplugd-theme` cookie. An inline script in
  `__root.tsx` sets the `dark` class before first paint.
- Check every new screen in both themes.

### 5.3 i18n
- `src/lib/i18n/en.ts` is the source dictionary. Its type (`Messages`)
  forces every other language file (`hr.ts`) to have the same keys.
- Use it with `const { t, usdc } = useI18n()` then `t.home.leftToday`.
  Texts with numbers or names are functions: `t.home.daysLeft(8)`.
- Adding a string: add the key to `en.ts`, then to every other
  language. `tsc` fails if one is missing.
- Adding a language: add the code to `locales` in `src/lib/prefs.ts`,
  copy `en.ts` to `<code>.ts`, translate, register it in
  `src/lib/i18n/index.tsx`, and add its separators in
  `src/lib/solana/amount.ts`.
- The language is saved in the `unplugd-locale` cookie. Without it, the
  server picks it from the `Accept-Language` header, else English.
- Amounts are always shown with `usdc(amount)` from `useI18n()` (it
  uses the right decimal separator for the language).
- User content (pool names, goals) is not translated.

## 6. Solana conventions (everyone aligns on these)

### 6.1 Network and money
- **Devnet only.** Never mainnet, never real money.
- The currency is **USDC on devnet**: mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`
  (Circle devnet USDC, faucet: https://faucet.circle.com). The mint goes
  in env (`VITE_USDC_MINT`), do not hardcode it in components.
- Amounts are **always `bigint` in base units** (USDC has 6 decimals:
  `1 USDC = 1_000_000n`). Never `number` or float for money. One helper
  in `src/lib/solana/amount.ts` converts for display.
- The RPC URL goes in env (`VITE_SOLANA_RPC_URL`). For the demo use a
  free devnet RPC (Helius, Triton or similar), because the public
  `api.devnet.solana.com` is rate limited.

### 6.2 Frontend
- The JS client is **`@solana/kit`**. **Do not use `@solana/web3.js` v1**
  (it is in maintenance mode) and do not mix it with kit.
- Token instructions through `@solana-program/token` and
  `@solana-program/system`.
- Wallet connection through **Wallet Standard**: `@solana/react` +
  `@solana/kit-plugin-wallet` + `@solana/kit-plugin-rpc`. One client
  (`createClient().use(walletSigner({ chain: 'solana:devnet' })).use(solanaRpc(...))`)
  and one `ClientProvider` in the root route. Do not build your own
  wallet contexts.
- Wallet hooks come from `@solana/kit-plugin-wallet/react`
  (`useWallets`, `useConnect`, `useConnectedWallet`, ...). Check the
  current version in the docs before you start:
  https://solana.com/docs/frontend/react-hooks
- Mobile:
  - **Android (Chrome PWA)**: Mobile Wallet Adapter (package
    `@solana-mobile/wallet-standard-mobile`) registers as a Wallet
    Standard wallet, so it works through the same code.
  - **iOS (Safari PWA)**: there is no MWA. Open the app in the Phantom /
    Solflare in-app browser (deep link). Known limitation (see README,
    risks).
- Wallet and Solana code runs only on the client. In TanStack Start do
  not run it during SSR (use `ClientOnly` or a lazy import).
- The client for our program is **generated with Codama** from the
  Anchor IDL into `apps/web/src/generated/`. Do not edit it by hand.
- **The IDL is committed** at `programs/unplugd/idl/unplugd.json`, so
  web work does not need Rust. Every PR that changes the program runs
  `anchor build`, copies `target/idl/unplugd.json` there and commits it.
  Codegen reads that file: after it changes, `pnpm codegen` and commit
  the generated files.

### 6.3 On-chain program (Anchor)
- One program: `programs/unplugd`. Anchor **1.1.x**, `anchor-spl` with
  `token_interface` and `transfer_checked`.
- The program ID is in `Anchor.toml` and `declare_id!`. Only the deploy
  task changes it.
- All accounts are **PDAs** with clear seeds. The agreed model:

| Account | Seeds | Holds |
| --- | --- | --- |
| `Pool` | `["pool", creator, pool_id]` | name, goal (e.g. "Weekend on Hvar", 600 USDC), members, collected, paid out, payout count |
| `pool_vault` | `["pool_vault", pool]` | token account with the pool money |
| `Challenge` | `["challenge", pool, challenge_id]` | mode (`Sot`), daily limit (min), stake per player, number of days, start, oracle, state, day length (s) |
| `Participant` | `["participant", challenge, user]` | staked, lost, reported days and lost days (bitmaps, bit d = day d), refunded |
| `stake_vault` | `["stake_vault", challenge]` | token account with the stakes |
| `Payout` | `["payout", pool, payout_id]` | recipient token account, amount, approvals, executed |

- Limits (in `state.rs`): pool name up to 40 bytes, up to 16 members,
  challenges of 1–64 days, daily limit 1–1440 min, stake ≥ days, a day
  of 120–86 400 s in whole minutes (86 400 for real challenges; shorter ones are for demos
  and tests, and their limit must be shorter than the day). Players can
  join a challenge until the end of its first day.
- Instructions: `create_pool`, `join_pool`, `create_challenge`,
  `join_challenge` (pays the stake), `report_days` (signed by the
  oracle, once per player after the last day; `report_day` records a
  single day), `settle` / `claim_refund` (after the end),
  `propose_payout`, `approve_payout` (majority of members),
  `execute_payout`.
- SOT mode rule: daily loss = `stake / number_of_days`. Every day over
  the limit, that amount moves from `stake_vault` to `pool_vault`. The
  player gets the rest back at the end.
- Money moves once. Phones send each finished day to the server, which
  stores it (§6.4); after the challenge's last day the oracle sends
  `report_days(minutes)` for each player: entry `d` is day `d`,
  `65535` = no report, days already recorded are skipped, and one
  token transfer carries the whole loss. A call with nothing new fails
  with `NothingToReport` (treated as done). `report_day` (one day, one
  transfer) works once a day is over (day `d` ends at
  `start + (d + 1) days`). The oracle has one more day after the last
  day; then anyone can `settle`. In `claim_refund`, **a day that was
  never reported counts as over the limit**, so turning off tracking
  does not pay.
- **A claim waits for the final reports.** `settle` ends `report_days`,
  and every day still only in D1 would then count as over the limit.
  So the app's claim (`claimRefund`, `src/lib/solana/game.ts`) first
  asks the server to finish the reports and only settles when the
  answer says `done`; otherwise it shows "Results are still being
  recorded" and the player tries again. Three days after `settleAfter`
  it settles anyway, so a lost oracle key cannot lock stakes. Anyone
  calling `settle` directly skips this; closing that gap needs a
  program change (see TASKS.md).
- A payout needs approvals from more than half of the current members;
  the proposer's vote counts. Anyone can execute it once it has them.
- No `unwrap()` on user data. Use `require!` and your own
  `#[error_code]` errors. Arithmetic only with `checked_*`.
- Every new instruction gets a test (LiteSVM or Anchor test) in the same PR.

### 6.4 Oracle and secrets
- `report_days` is signed by the backend **oracle keypair**. Its key
  (and the program deploy key) comes from `sec get NAME`, never from
  the repo. `*.json` keypairs are in `.gitignore`.
- The oracle logic lives in `apps/web/src/server/oracle/`. The Android
  app calls it through the server route `POST /api/sot/report`
  (`src/routes/api.sot.report.ts`), because it needs a stable URL.
- A report counts only if the wallet linked the phone's device key
  (`deviceLinkMessage`) and the device key signed the report
  (`dayReportMessage`, both in `src/lib/oracle/messages.ts`).
- The oracle takes SOT only from the Android app (§6.5). Keep a record
  of every report (who, day, minutes).
- A staked challenge's day report is checked against the challenge
  on-chain (participant, day in range and over, not settled), then
  stored in D1 (`chain_reports`, the record; the first report of a day
  wins) and answered `200 { stored }`. Nothing is sent per day. Once
  the last day is over, `report_days` is sent once per player
  (`src/server/oracle/final.ts`, `finalize.ts`). It runs when a report
  arrives after the last day (in the background, `waitUntil`), and
  through the server function `finalizeMyChallenge` (any page may call
  it; it is idempotent): Home asks again with a growing wait until the
  answer says `done`, and a claim asks first (§6.3). One run sends at
  most 4 players (a Worker call has 50 subrequests on the free plan);
  `done` stays false until none are left. There is no cron yet, so
  reports only go out while someone has the app open or reports.
- Until then the page shows the stored days (`getPendingReports`) as
  results: over the limit is lost, within it won. The chain wins where
  it has a day.

### 6.5 SOT source: Android only
No web API can read screen time, on Android or iOS (File System Access
and Idle Detection do not help either), so a plain PWA cannot do it.
Decided with Pop: **unplugd is Android only.** No iOS, no screenshot
check-in (see README, "Where SOT comes from").

- **Automatic, through the TWA wrapper** in `apps/android/`.
  - The wrapper opens the deployed PWA in Chrome, so there is no
    second frontend. The site must serve
    `/.well-known/assetlinks.json` with the APK signing fingerprint.
  - Kotlin reads `UsageStatsManager.queryEvents()`. The user grants
    "Usage access" (`PACKAGE_USAGE_STATS`) once, in system settings.
  - SOT = time apps are in the foreground (`ACTIVITY_RESUMED` /
    `ACTIVITY_PAUSED`) within a challenge day (day `d` runs from
    `start + d days` to `start + (d + 1) days`, as in the program), without
    the launcher, System UI and unplugd itself, and without time with
    the screen off or behind the lock screen (`SCREEN_NON_INTERACTIVE` /
    `SCREEN_INTERACTIVE`, `KEYGUARD_SHOWN` / `KEYGUARD_HIDDEN`). Checked
    against Digital Wellbeing on a real phone (T24). Do not use
    `queryUsageStats(INTERVAL_DAILY)`: its buckets are fixed calendar
    days, not challenge days.
  - Android keeps the events only for a few days, so the app sends
    every finished day and catches up on missed days. A day it no longer
    has events for is not sent, so it counts as over the limit.
  - The page talks to the wrapper through deep links, which any page can
    open, so the app trusts neither as is: `unplugd://link` (kept only if
    the wallet's signature of `deviceLinkMessage` checks out) and
    `unplugd://challenge?address=…` (the app reads `start` and `days`
    from the challenge account). Home asks for today's minutes with
    `unplugd://today?from=…`; the app reopens it with
    `today=<from>:<minutes>:<at>`, a number that is only shown and never
    reaches the oracle (T32). Linking the phone to a wallet is only needed
    for staked challenges, from Settings (T40). Details in
    `apps/android/README.md`.
  - The app opens straight into the web app (Chrome when installed); its
    only native screen asks for Usage access.

### 6.6 Database: everything but money (T40)
- **The chain only holds money**: stakes, the pool, payouts. Players,
  challenges, crews and screen time live in **Cloudflare D1** (binding `DB`
  in `apps/web/wrangler.jsonc`, schema in `apps/web/migrations/`, queries in
  `src/server/db/`). Free play (stake 0) lives only there: no wallet, no SOL.
- **The phone is the player.** Its device address is the player id. The app
  opens every page with `session=<device>.<issued>.<signature>`
  (`sessionMessage` in `src/lib/oracle/messages.ts` and `Messages.kt`).
  Server functions check it on every call; never trust a player id from the
  page otherwise.
- A phone without a wallet link reports free challenges for itself (its own
  key as the wallet). On-chain challenges still need the link, and their days
  wait until it exists.
- **Live minutes** (T43, T52): on each app open and then every 3 minutes
  (`LiveWorker`, a chain of one-time jobs; a third of a short demo day, at
  least 1 minute), the phone sends today's minutes so far for every running
  free challenge to `POST /api/sot/live`, signed by the device key
  (`liveMessage`). Unchanged minutes are sent again only after 10 minutes.
  The minutes only grow while the screen is on, which is when Doze lets the
  jobs run on time. They are only shown to the crew; a day's result still
  comes from its report after it ends. Home refreshes them every 30 s without
  a loading state (`refreshResources`) and mutes minutes older than 20
  minutes (`src/lib/crewRank.ts`).
- New tables or columns: a new numbered file in `apps/web/migrations/`,
  never an edit of an applied one. `pnpm db:migrate` locally; `pnpm cf-deploy`
  applies them remotely.

## 7. Design

- Source of truth: `design/unplugd — web3 app.html` (8 screens: Start,
  Home, New SOT challenge, Pool, Game modes, Stats, Challenge a friend,
  Desktop home). The design is light only; the dark theme uses the
  same structure with the dark tokens. Mobile first, 390 px wide.
- Fonts: **Barlow Semi Condensed** (big numbers and headings),
  **Inter** (text), **JetBrains Mono** (labels, e.g. `DAY 6 / 14`).
- Colors: only through tokens (§5.2).

## 8. Before a task is done

1. `vfy` passes (typecheck, lint, check).
2. Tests pass (`pnpm test`, `anchor test` if you touched the program).
3. `cccc` on the changed files.
4. Real result checked (app running, screenshot at mobile width, in
   light and dark, in every language).
5. `deslop`, then `pr-review` (loadout skills).
6. TASKS.md updated in the same branch: task marked done, your name in
   Who, "Already done" line updated, new or changed tasks added (§2).
7. PR to `main`, with what and why, and a link to the task in TASKS.md.
   No AI attribution in it (read it back after creating it).
8. Merge it yourself (§2). Nobody else has to approve it.
