# Zadaci

Svaki zadatak = jedna grana = jedan PR (vidi [AGENTS.md](AGENTS.md)).
Kad uzmeš zadatak, upiši svoje ime u stupac **Tko** (kroz mali PR ili
dogovor u grupi), da dvoje ne radi isto.

Oznake: **P0** = potrebno za demo, **P1** = jako poželjno, **P2** = ako stignemo.

## Pregled

| # | Zadatak | Grana | Prioritet | Ovisi o | Tko |
| --- | --- | --- | --- | --- | --- |
| T01 | Postavi TanStack Start app i pnpm workspace | `chore/web-setup` | P0 | — | |
| T02 | Postavi Anchor workspace i prazan program | `chore/anchor-setup` | P0 | — | |
| T03 | Dizajn tokeni, fontovi i layout s donjom navigacijom | `feat/design-system` | P0 | T01 | |
| T04 | PWA: manifest, ikone, service worker, "Dodaj na početni zaslon" | `feat/pwa` | P0 | T01 | |
| T05 | Solana klijent i spajanje walleta | `feat/wallet` | P0 | T01 | |
| T06 | Program: Pool, Challenge, join, vaultovi | `program/core` | P0 | T02 | |
| T07 | Program: report_day, settle, refund, payout s glasanjem | `program/settlement` | P0 | T06 | |
| T08 | Odluka i prototip: kako dobivamo SOT | `feat/sot-source` | P0 | — | |
| T09 | Oracle server funkcija (`report_day`) | `feat/oracle` | P0 | T07, T08 | |
| T10 | Codama codegen i hookovi za program | `feat/program-client` | P0 | T05, T06 | |
| T11 | Ekran: Start i onboarding | `feat/screen-start` | P0 | T03, T05 | |
| T12 | Ekran: Novi SOT izazov | `feat/screen-new-challenge` | P0 | T03, T10 | |
| T13 | Ekran: Početna | `feat/screen-home` | P0 | T03, T10 | |
| T14 | Ekran: Pool s prijateljima | `feat/screen-pool` | P1 | T03, T10 | |
| T15 | Pozivni link za ekipu (`/j/<kod>`) | `feat/invite-link` | P1 | T12 | |
| T16 | Ekran: Statistika | `feat/screen-stats` | P1 | T13 | |
| T17 | Ekran: Gamemodovi | `feat/screen-modes` | P1 | T03 | |
| T18 | Ekran i mod: SOT dvoboj (izazovi prijatelja) | `feat/sot-duel` | P2 | T07, T12 | |
| T19 | Desktop layout početne | `feat/desktop-home` | P2 | T13 | |
| T20 | Devnet faucet korak (SOL + USDC) | `feat/devnet-faucet` | P1 | T05 | |
| T21 | Deploy programa na devnet i weba (Vercel / Cloudflare) | `chore/deploy` | P0 | T07, T13 | |
| T22 | Demo skripta i seed podaci (4 igrača, Hvar) | `chore/demo-seed` | P1 | T21 | |

## Detalji

### T01 · Postavi TanStack Start app i pnpm workspace
- `apps/web` s TanStack Startom (React 19, TypeScript strict).
- Root `pnpm-workspace.yaml` već postoji. Dodaj skripte `dev`, `build`,
  `typecheck`, `lint`, `check`, `test` (Vitest) u root i `apps/web`.
- ESLint + Prettier (ili Biome, ali jedno, dogovor u PR-u).
- Gotovo kad: `pnpm dev` pokrene prazan app, `vfy` prolazi.

### T02 · Postavi Anchor workspace i prazan program
- `Anchor.toml` u rootu, `programs/unplugd` (Anchor 1.1.x), cluster devnet.
- Testovi u `tests/` (LiteSVM ili Anchor test).
- `.gitignore` za `target/` i keypairove.
- Gotovo kad: `anchor build` i `anchor test` prolaze s jednom `initialize` instrukcijom.

### T03 · Dizajn tokeni, fontovi i layout
- Tailwind v4 tema s bojama i fontovima iz AGENTS.md §5.
- Komponente: donja navigacija (Početna, Modovi, +, Pool, Statistika),
  kartica, avatar s inicijalom, "pill" za iznos (`42,86 USDC`), veliki broj.
- Gotovo kad: prazne rute za sve tabove i screenshot na 390 px izgleda kao dizajn.

### T04 · PWA
- `manifest.webmanifest` (ime, ikone, `display: standalone`, boje teme).
- Service worker (offline ljuska aplikacije).
- Upute za instalaciju na Androidu i iOS-u u aplikaciji.
- Gotovo kad: Lighthouse PWA provjera prolazi i app se instalira na mobitel.

### T05 · Solana klijent i spajanje walleta
- `src/lib/solana/client.ts`: `@solana/kit` klijent s `walletSigner` i `solanaRpc` (devnet).
- `ClientProvider` u root routeu, samo na klijentu.
- Gumb "Poveži novčanik", prikaz adrese i USDC balansa.
- Android: Mobile Wallet Adapter. iOS: deep link u Phantom / Solflare.
- `src/lib/solana/amount.ts`: `bigint` ↔ prikaz (`hr-HR`).
- Gotovo kad: spajanje radi s Phantomom na desktopu i na Android mobitelu.

### T06 · Program: Pool, Challenge, join, vaultovi
- Računi i seedovi iz AGENTS.md §4.3.
- Instrukcije: `create_pool`, `join_pool`, `create_challenge`, `join_challenge` (uplata uloga u `stake_vault`).
- Testovi za svaku instrukciju, uključujući greške (dupli join, krivi mint).

### T07 · Program: report_day, settle, refund, payout
- `report_day(day, minutes)`: samo oracle, jednom po danu po igraču. Ako je preko limita, prebaci `ulog / dani` u `pool_vault`.
- `settle` / `claim_refund` nakon kraja izazova.
- `propose_payout`, `approve_payout` (većina), `execute_payout`.
- Testovi s pomicanjem vremena (LiteSVM clock).

### T08 · Odluka i prototip: kako dobivamo SOT
- Usporedi opcije iz README-a (screenshot + AI, automatizacija, companion APK, ekipa potvrđuje).
- Napravi prototip odabrane opcije: npr. upload screenshota → AI izvuče minute → JSON.
- Rezultat: kratki zapis odluke u README-u i radni prototip.
- **Ovo je najveći rizik projekta, krenuti odmah.**

### T09 · Oracle server funkcija
- Server funkcija prima dnevni SOT (iz T08), provjeri ga i pošalje `report_day` potpisan oracle ključem (`sec get unplugd-oracle`).
- Zapis prijave (tko, dan, minute, dokaz) za osporavanje.

### T10 · Codama codegen i hookovi
- `pnpm codegen`: IDL → `apps/web/src/generated/`.
- Hookovi: `usePool`, `useChallenge`, `useParticipants`, `useCreateChallenge`, `useJoinChallenge`.

### T11–T19 · Ekrani
Svaki ekran prati odgovarajući okvir iz `design/`, s pravim podacima s lanca (preko T10), i stanjima: učitavanje, prazno, greška. Screenshot na 390 px u PR-u.

- **T12 Novi SOT izazov**: Solo / Ekipa, limit (h, min), ulog, trajanje, cilj. Pokazuje izračun "svaki dan preko 3h gubiš 3,57 USDC". Gumb "Zaključaj 50 USDC i kreni".
- **T13 Početna**: dan X / Y, niz (🔥), balans, preostalo danas, ekipa danas (rang), kartica poola.
- **T14 Pool**: cilj, prikupljeno, tko je koliko ubacio, glasanje za isplatu.
- **T18 SOT dvoboj**: 1 na 1, isti limit, ulog, trajanje, "Pošalji izazov".

### T20 · Devnet faucet korak
- Ako korisnik nema SOL ili USDC na devnetu, pokaži kako ih dobiti (airdrop za SOL, Circle faucet za USDC).

### T21 · Deploy
- Program na devnet, ID u `Anchor.toml`, `declare_id!` i env.
- Web na Vercel ili Cloudflare (HTTPS je obavezan za PWA).

### T22 · Demo
- Skripta koja napravi pool "Vikend na Hvaru", 4 igrača, i nekoliko dana prijava.
- Scenarij prezentacije od 3 minute.
