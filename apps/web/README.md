# apps/web

TanStack Start + Tailwind v4. Screens read data through the hooks in
`src/lib/data` (the contract with the Solana client is at the top of
`index.ts`). There is no mock data: until T10 exists, the challenge
hooks throw `NotConnectedError`, and the screens that need them show
the "Not connected to the unplugd program yet" error screen.

```sh
pnpm install
pnpm dev        # http://localhost:3000 (also on the network, for a phone)
```

### Oracle (`POST /api/sot/report`)

The server stores every day a phone sends and, after the challenge's last
day, signs one `report_days` per player with the oracle key, which only
lives in `sec`. Without it the days stay stored (the report still answers
200) and the final report waits until the key is there:

```sh
ORACLE_SECRET_KEY="$(sec get unplugd-oracle)" pnpm dev
```

The oracle (`B73t98zU…EjEWdPu`) pays each `report_days` fee, so it needs
some devnet SOL. Answers: 200 `{ stored }` once the day is in the
database; 400 only when the day can never be stored (e.g.
`ChallengeSettled`, `not-a-participant`), because the phone then drops
it; 503 with `Retry-After` for the rest (a day not over yet, the RPC).

### Deploy (Cloudflare Workers)

The app runs as a Cloudflare Worker: the Cloudflare Vite plugin builds it
(`vite.config.ts`) and `wrangler.jsonc` describes it. Live at
https://unplugd.pop-sites.workers.dev.

```sh
pnpm exec wrangler login   # once, in apps/web
pnpm cf-deploy             # vite build && wrangler deploy
```

- The `VITE_*` values (RPC URL, program ID, USDC mint, oracle address) are
  read at **build** time from `.env` in the repo root (see `.env.example`)
  and end up in the page, so they are public by nature. For the demo, put
  a Helius (or similar) devnet RPC URL in your local `.env` as
  `VITE_SOLANA_RPC_URL` before deploying; never commit `.env`.
- The oracle's key is a Worker secret, set once from `sec`:
  `sec get unplugd-oracle | pnpm exec wrangler secret put ORACLE_SECRET_KEY`.
  Without it, `POST /api/sot/report` answers 503 and the phone keeps the
  days queued.
- `pnpm preview` runs the built Worker locally (workerd) on port 4173.
- Cloudflare Workers Builds (deploy on push) works with its defaults, from
  the repo root: `pnpm run build` also writes `.wrangler/deploy/config.json`
  there (`scripts/wrangler-redirect.mjs`), so `npx wrangler deploy` finds
  this Worker. Its build has no `.env`: the `VITE_*` values fall back to
  `.env.example`'s, and a demo RPC URL goes in the build's variables.

### Testing on a phone

`pnpm dev` works on a phone on the same Wi-Fi (`http://<your-ip>:3000`),
but without the service worker, and a phone only installs a PWA over
HTTPS. To test install and offline:

```sh
pnpm build
pnpm preview                                         # http://localhost:4173
npx cloudflared tunnel --url http://localhost:4173   # prints an https://….trycloudflare.com link
```

Open the link on the phone. Android Chrome shows "Install app" (also in
Settings → App); on iOS use Safari → Share → Add to Home Screen. ngrok
works too (`ngrok http 4173`). On a computer, Chrome shows the install
icon in the address bar at http://localhost:4173.

To see the empty state, temporarily make a hook in
`src/lib/data/index.ts` return `null` (e.g. `useMyChallenge`). Do not
commit sample data.

| Route | Screen |
| --- | --- |
| `/` | Start |
| `/home` | Home (desktop layout on wide screens) |
| `/challenge/new` | New SOT challenge |
| `/pool` | Pool with friends |
| `/modes` | Game modes |
| `/stats` | Stats |
| `/duel/$friendId` | Challenge a friend (`$friendId` is the friend's wallet address) |
| `/j/$code` | Crew invite link: connects the wallet and joins the challenge |
| `/link-device` | Opened by the Android app: the wallet signs the device link, sent back through `unplugd://link` (`src/lib/androidApp.ts`) |
| `/settings` | Language, theme, wallet, version |

- **i18n**: all UI text is in `src/lib/i18n/en.ts` and `hr.ts`. Use
  `const { t, usdc } = useI18n()`. A missing key in any language fails
  `pnpm typecheck`. See AGENTS.md §5.3.
- **Theme**: colors are tokens in `src/styles.css` (light in `@theme`,
  dark in `.dark`). Use `bg-canvas`, `text-muted`, `bg-lime`,
  `text-on-accent`..., never hex values. See AGENTS.md §5.2.
- Language and theme are saved in cookies (`unplugd-locale`,
  `unplugd-theme`) so the server renders them on the first request.
- Shared components: `src/components/ui.tsx`, icons in
  `src/components/icons.tsx`, bottom navigation in `BottomNav.tsx`,
  switches in `PrefSwitches.tsx`.
- **Motion**: CSS only, in `src/styles.css`. `Screen` staggers its
  children in (`stagger`); use `pop`, `grow-x` / `grow-y` (with
  `--i` for a stagger) on single elements, `SlideThumb` for segmented
  controls, and `useCountUp` / `CountUsdc` (`src/lib/motion.ts`) for big
  numbers. Route changes and theme switches are view transitions.
  Everything spatial is off under `prefers-reduced-motion: reduce`.
- Amounts are `bigint` (`src/lib/solana/amount.ts`).
- **Wallet**: one Kit client in `src/lib/solana/client.ts` (RPC URL and
  USDC mint from env, see `config.ts`), published by `ClientProvider` in
  `__root.tsx`. Screens use `useWallet()` (status, address, wallet list,
  connect / disconnect) and `useBalances()` (SOL and USDC) from
  `src/lib/data`. Both are safe during SSR: `ready` is false until the
  page hydrates. UI: `ConnectWallet` and `WalletCard` in
  `src/components/Wallet.tsx`. Mobile Wallet Adapter registers itself on
  Android over HTTPS (or localhost); on a phone without it (e.g. plain
  http) the app offers links that open it in the Phantom or Solflare
  browser.
- **Test funds**: when the connected wallet has under 0.05 SOL or no
  USDC, the wallet card in Settings shows `FundWallet`
  (`src/components/Faucet.tsx`): links to faucet.solana.com and
  faucet.circle.com, copy address, refresh. The public devnet RPC no
  longer airdrops SOL, so there is no in-app airdrop.
- **Game modes**: the list on `/modes` comes from `src/lib/modes.ts`.
  To add a mode, add it there and add its texts under `modes.items` in
  every language.
- **PWA**: `public/manifest.webmanifest`, icons in `public/icons/`
  (`icon.svg` is the source of the PNGs), service worker in
  `public/sw.js`. The service worker is registered only in builds, so
  test it with `pnpm build` and `pnpm exec vite preview`. Install state
  and the "Add to Home Screen" prompt live in `src/lib/pwa.ts`; the
  install card is in Settings, and the Start screen shows an install
  button when the browser offers one.
- **Desktop**: from `lg` up, screens get the top bar
  (`DesktopHeader.tsx`) instead of the bottom navigation. Pass
  `desktop="narrow"` (forms) or `desktop="wide"` (two columns) to
  `Screen`.
- `src/routeTree.gen.ts` is generated by TanStack Router, do not edit it.
