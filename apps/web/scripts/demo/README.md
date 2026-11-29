# Demo (T22)

`pnpm demo` seeds devnet for the demo: the "Weekend on Hvar" crew pool,
three scripted players (Marko, Ana, Luka) and the demo phone as the
fourth. The plan (amounts, limit, minutes per day) is in `plan.ts`.

## Time is real

A challenge cannot start in the past, and a day can be reported only
after it ends. Each challenge has its own day length (T33), and the demo
uses **10-minute days** (`DAY_SECONDS` in `plan.ts`), so the 3-day
challenge, the reports, `settle` and the refunds all fit in about 40
minutes. Run `create` about half an hour before the demo. For real days,
`DEMO_DAY_SECONDS=86400 pnpm demo create` at least 24 h before.

## Keys

All keys stay in `sec`. The script reads them with `sec get` (or from the
env var of the same purpose) and keeps them in memory.

| `sec` name | What | Who |
| --- | --- | --- |
| `unplugd-demo-seed` | the seed every crew wallet and device key comes from | `pnpm demo keys` makes it |
| `unplugd-demo-funder` | a devnet wallet with SOL and USDC that pays the crew | you; any keypair file |
| `unplugd-oracle` | the oracle that signs `report_days` (and the legacy `report_day`) | only punff (`report --direct`, legacy) |

## Steps

1. Funder: put a devnet keypair in `sec`, then fund its address with
   about 0.5 SOL (https://faucet.solana.com) and 20 USDC
   (https://faucet.circle.com, Solana Devnet).
   ```sh
   sec set unplugd-demo-funder < ~/.config/solana/id.json
   ```
2. `pnpm demo keys` once. It stores the crew seed in `sec`.
3. `pnpm demo fund`: each scripted player gets SOL for rent and fees and
   the 5 USDC stake. Safe to run again; it only tops up.
4. `pnpm demo create`, about half an hour before the demo. It creates the
   pool and a 3-day challenge of 10-minute days that starts 2 minutes later; the crew joins.
   It prints the invite link for the demo phone (set `DEMO_SITE_URL` to
   the deployed site). The phone must join before day 1 ends.
5. After day 1 ends: `pnpm demo report` sends each player's finished
   days, signed like the Android app (device key linked by the wallet),
   to `DEMO_ORACLE_URL/api/sot/report`. The server stores them (a day
   sent twice answers `"stored":false`, so running it again is
   harmless); the web app there puts them on-chain once after the last
   day (T45), so it needs `ORACLE_SECRET_KEY` by then. `pnpm demo status`
   shows `-` for those days until then. `report --direct` is the legacy
   per-day path: punff signs `report_day` with `unplugd-oracle` on his
   machine and the days are on-chain at once. Both are safe to run again.
6. `pnpm demo status` at any time: the day, each player's days
   (`ok` / `over` / `-`), losses and the pool.
7. After the last day, run `pnpm demo report` once more (or open Home
   in the app): that puts every player's days on-chain. Then
   `pnpm demo finish` once the oracle's extra day is over: it settles the
   challenge and claims each scripted player's refund (unreported days go
   to the pool). It refuses to settle while a player has no day on-chain,
   because settling ends the final reports (`--force` settles anyway). The
   demo phone claims its own in the app, which waits for the final
   reports by itself.

Short days use a 5-minute limit (a 10-minute day has only 10 minutes of
screen time), and the scripted minutes are scaled to match.

`.demo/state.json` (git-ignored) holds the pool and challenge addresses.
Run `create` again for a fresh challenge.

## The 3-minute script

1. **The problem (20 s).** "We all say we'll use our phones less. Nobody
   does, because nothing is at stake."
2. **The idea (30 s).** Start screen. "unplugd: stake money on a daily
   screen-time limit. Go over it, and part of your stake goes into the
   crew pool, for a trip together. Here, a weekend on Hvar."
3. **The crew (40 s).** Home and Pool on the demo phone: four players,
   the limit, what is left today. `pnpm demo status` on the laptop:
   Marko and Luka went over on day 1, so the app already shows it as
   lost (the money moves after the last day); Ana stayed under and keeps
   her stake.
4. **How screen time gets in (40 s).** The Android app reads screen time
   like Digital Wellbeing and sends each finished day, signed by the
   phone's own key that the wallet linked once. The oracle checks both
   signatures and stores the day; after the last day it signs one
   `report_days` per player, and the program moves the loss in one
   transfer. Show a `DayReported` event on the explorer.
5. **Why on-chain (30 s).** The stakes sit in a program vault, not with
   us. The rules are public: the loss per day is `stake / days`, payouts
   need a majority of the crew. Devnet, test USDC.
6. **Honest limits (20 s).** The oracle is trusted, and a player could
   fake a device key. Android only. Next: more game modes and duels.
