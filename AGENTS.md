# AGENTS.md — unplugd

Pravila za sve koji rade na repou, i ljude i AI agente (Claude Code,
Codex, Cursor...). Ako se nešto ovdje sukobi s tvojim navikama, vrijedi
ovaj dokument. Ideja projekta je u [README.md](README.md), a zadaci u
[TASKS.md](TASKS.md).

Repo: https://github.com/PetarPoP/unplugd

---

## 0. Loadout je pravilo broj 1

Svi rade **isključivo** s loadoutom. Bez njega se ne radi na ovom repou.
Loadout postavlja pravila, skillove, hookove i helpere (`sec`, `vfy`,
`pr-wait`, `cccc`) za Claude Code, i isključuje AI potpis u commitovima.

| OS | Koji loadout | Instalacija |
| --- | --- | --- |
| **Windows** | Popov loadout (Windows port, mapa `windows/`) | `powershell -ExecutionPolicy Bypass -File windows\install.ps1` iz mape loadouta |
| **Linux** (i macOS) | obični loadout: https://github.com/omznc/loadout | `git clone --recurse-submodules --shallow-submodules https://github.com/omznc/loadout.git ~/loadout && ~/loadout/install.sh` |

- Windows port **nije** na GitHubu, nalazi se samo u Popovoj lokalnoj
  kopiji. Uzmi ga od Pope (cijela mapa loadouta s `windows/`), pa
  pokreni `install.ps1`. Zahtjevi: Python 3.8+, Git for Windows (Git
  Bash), po želji `jq`, `gh`, `rg`, `psutil`.
- Nakon instalacije otvori novu Claude Code sesiju i provjeri da se
  učitao `~/.claude/CLAUDE.md` s import linijom loadouta.
- Ažuriranje: `git -C ~/loadout pull` (na Windowsu nakon pulla ponovno
  pokreni `install.ps1`).
- Ne mijenjaj loadout pravila unutar ovog repoa. Ako nešto fali, dogovor
  ide preko Pope i mijenja se u loadoutu, ne lokalno.

Što loadout traži, ukratko (detalji su u njegovom `CLAUDE.md`):
- bez atribucije Claudeu / Anthropicu bilo gdje,
- staging datoteka po putanji (nikad `git add -A`, `git add .`, `git commit -a`),
- prije nego je grana gotova: `deslop`, pa `pr-review`,
- tajne samo preko `sec` (nikad u kodu, commitu ili poruci),
- `cccc` za složenost nakon promjena koda,
- `vfy` za typecheck, check i lint,
- `modern-web-guidance` skill jednom po zadatku prije rada na UI-ju,
- provjera stvarnog rezultata (pokreni app ili screenshot) prije nego kažeš da radi.

## 1. Git i grane

- **Svaki zadatak ima svoju granu.** Jedan zadatak iz [TASKS.md](TASKS.md)
  = jedna grana = jedan PR. Imena: `feat/<kratko>`, `fix/<kratko>`,
  `chore/<kratko>`, `docs/<kratko>`, `program/<kratko>` (za Anchor program).
  Ime grane je navedeno uz svaki zadatak u TASKS.md.
- Radi **samo na lokalno pullanim granama**, u svom lokalnom klonu:
  ```sh
  git switch main
  git pull --ff-only
  git switch -c feat/ime-zadatka
  ```
  Prije PR-a: `git fetch origin && git rebase origin/main`.
- Ne pushaj iz cloud sesija (Claude Code na webu, cloud agenti, GitHub
  Actions botovi i sl.). Push ide samo s tvog računala, s tvojim git
  identitetom (`user.name`, `user.email`). Agent na tvom računalu smije
  commitati, ali commit je tvoj.
- **Bez AI potpisa**: nema `Co-Authored-By: Claude...`, nema
  "Generated with Claude Code", nema linkova na AI sesije u commitovima,
  PR-ovima, komentarima ni kodu. Loadout to već isključuje
  (`attribution` je prazan), nemoj ga vraćati.
- Commit poruke: conventional commits (`feat: ...`, `fix: ...`,
  `chore: ...`), imperativ, do 50 znakova u naslovu, bez točke. U tijelu
  objasni zašto.
- U `main` se ne pusha direktno. Sve ide kroz PR, a merge radi netko
  drugi iz ekipe ili Pop.
- Ne prepisuj tuđu povijest (`push --force` samo na svoju granu, i to
  `--force-with-lease`).

## 2. Stack

| Dio | Izbor |
| --- | --- |
| Web app | **TanStack Start** (React 19, file-based routing, server funkcije), Vite |
| Instalacija | **PWA** (manifest + service worker), bez Play Storea i App Storea |
| Stil | Tailwind CSS v4, tokeni iz dizajna (vidi §5) |
| Blockchain | **Solana devnet**, USDC (SPL token) |
| On-chain program | **Anchor 1.1.x** (Rust) |
| JS klijent | **`@solana/kit`** + generirani klijent (Codama) |
| Package manager | **pnpm** (workspace) |
| Testovi | Vitest (web), LiteSVM / Anchor testovi (program), Surfpool za integraciju |

Ne uvodi novi framework, state library, UI kit ili package manager bez
dogovora u PR-u ili s Popom.

## 3. Struktura repoa

```
unplugd/
├── apps/web/              # TanStack Start PWA
│   ├── src/routes/        # stranice (file-based routing)
│   ├── src/components/
│   ├── src/lib/solana/    # client setup, hooks, formatiranje iznosa
│   ├── src/generated/     # Codama klijent (NE uređivati ručno)
│   └── src/server/        # server funkcije (oracle, SOT izvještaji)
├── programs/unplugd/      # Anchor program
├── tests/                 # testovi programa
├── design/                # dizajn (HTML export)
├── Anchor.toml
├── pnpm-workspace.yaml
├── AGENTS.md  README.md  TASKS.md
```

`package.json` u rootu i u `apps/web` mora imati skripte `typecheck`,
`lint` i `check`, jer ih loadoutov `vfy` pokreće.

## 4. Solana konvencije (svi se drže ovoga)

### 4.1 Mreža i novac
- Radimo **samo na devnetu**. Nikad mainnet, nikad pravi novac.
- Valuta je **USDC na devnetu**: mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`
  (Circle devnet USDC, faucet: https://faucet.circle.com). Mint ide u
  env (`VITE_USDC_MINT`), ne hardkodiraj ga po komponentama.
- Iznosi su **uvijek `bigint` u baznim jedinicama** (USDC ima 6
  decimala: `1 USDC = 1_000_000n`). Nikad `number` ni float za novac.
  Pretvaranje za prikaz radi jedan helper u `src/lib/solana/amount.ts`
  (prikaz u `hr-HR` formatu, npr. `42,86 USDC`).
- RPC URL ide u env (`VITE_SOLANA_RPC_URL`). Za demo uzmi besplatni
  devnet RPC (Helius, Triton ili sl.), jer javni `api.devnet.solana.com`
  ima rate limit.

### 4.2 Frontend
- JS klijent je **`@solana/kit`**. **Ne koristi `@solana/web3.js` v1**
  (u maintenance modu je) i ne miješaj ga s kitom.
- Instrukcije za tokene preko `@solana-program/token` i
  `@solana-program/system`.
- Spajanje walleta preko **Wallet Standarda**: `@solana/react` +
  `@solana/kit-plugin-wallet` + `@solana/kit-plugin-rpc`. Jedan klijent
  (`createClient().use(walletSigner({ chain: 'solana:devnet' })).use(solanaRpc(...))`)
  i jedan `ClientProvider` u root routeu. Ne radi vlastite wallet
  contexte.
- Hookovi za wallet dolaze iz `@solana/kit-plugin-wallet/react`
  (`useWallets`, `useConnect`, `useConnectedWallet`, ...). Prije rada
  provjeri trenutnu verziju u dokumentaciji:
  https://solana.com/docs/frontend/react-hooks
- Mobitel:
  - **Android (Chrome PWA)**: Mobile Wallet Adapter (paket
    `@solana-mobile/wallet-standard-mobile`) registrira se kao Wallet
    Standard wallet, pa radi kroz isti kod.
  - **iOS (Safari PWA)**: MWA ne postoji. Koristi se otvaranje u in-app
    browseru Phantoma / Solflarea (deep link). Ovo je poznato ograničenje
    (vidi README, rizici).
- Wallet i Solana kod rade samo na klijentu. U TanStack Startu ih ne
  pokreći tijekom SSR-a (koristi `ClientOnly` ili lazy import).
- Klijent za naš program se **generira Codamom** iz Anchor IDL-a u
  `apps/web/src/generated/`. Ne uređuj ga ručno. Nakon promjene programa:
  `anchor build`, pa `pnpm codegen`, i commitaj generirane datoteke u
  istom PR-u.

### 4.3 On-chain program (Anchor)
- Jedan program: `programs/unplugd`. Anchor **1.1.x**, `anchor-spl` s
  `token_interface` i `transfer_checked`.
- Program ID je u `Anchor.toml` i `declare_id!`. Mijenja ga samo task
  za deploy, ne usput.
- Svi računi su **PDA-ovi** s jasnim seedovima. Dogovoreni model:

| Račun | Seedovi | Što drži |
| --- | --- | --- |
| `Pool` | `["pool", creator, pool_id]` | ime, cilj (npr. "Vikend na Hvaru", 600 USDC), članovi, prikupljeno |
| `pool_vault` | `["pool_vault", pool]` | token račun s novcem poola |
| `Challenge` | `["challenge", pool, challenge_id]` | mod (`Sot`), dnevni limit (min), ulog po igraču, broj dana, start, oracle, stanje |
| `Participant` | `["participant", challenge, user]` | uloženo, izgubljeno, prijavljeni dani (bitmap) |
| `stake_vault` | `["stake_vault", challenge]` | token račun s ulozima |

- Instrukcije: `create_pool`, `join_pool`, `create_challenge`,
  `join_challenge` (uplata uloga), `report_day` (potpisuje oracle),
  `settle` / `claim_refund` (nakon kraja), `propose_payout`,
  `approve_payout` (većina članova), `execute_payout`.
- Pravilo SOT moda: dnevni gubitak = `ulog / broj_dana`. Svaki dan
  preko limita taj iznos ide iz `stake_vault` u `pool_vault`. Ostatak
  igrač dobije natrag na kraju.
- Nema `unwrap()` na korisničkim podacima. Koristi `require!` i vlastite
  `#[error_code]` greške. Aritmetika samo s `checked_*`.
- Svaka nova instrukcija dobije test (LiteSVM ili Anchor test) u istom PR-u.

### 4.4 Oracle i tajne
- `report_day` potpisuje **oracle keypair** backenda. Njegov ključ
  (i deploy ključ programa) dohvaća se preko `sec get NAME`, nikad
  nije u repou. `*.json` keypairovi su u `.gitignore`.
- Oracle logika živi u `apps/web/src/server/` kao server funkcija.

## 5. Dizajn

- Izvor istine: `design/unplugd — web3 app.html` (8 ekrana: Start,
  Početna, Novi SOT izazov, Pool, Gamemodovi, Statistika, Izazovi
  prijatelja, Desktop Početna). Mobile first, 390 px širina.
- Fontovi: **Barlow Semi Condensed** (veliki brojevi i naslovi),
  **Inter** (tekst), **JetBrains Mono** (labele, npr. `DAN 6 / 14`).
- Boje (tokeni u Tailwind temi, ne hardkodirane po komponentama):
  pozadina `#F4F2FB`, tekst `#23213A`, sekundarni tekst `#6B6880`,
  limeta akcent `#C8F07A`, tamna zelena `#4E7A0F`, ljubičasta
  `#6A55D8` / `#8C7FE0`, upozorenje (preko limita) `#B44D22`,
  amber `#9A6500`.
- Jezik sučelja je hrvatski.

## 6. Prije nego je zadatak gotov

1. `vfy` prolazi (typecheck, lint, check).
2. Testovi prolaze (`pnpm test`, `anchor test` ako si dirao program).
3. `cccc` na promijenjenim datotekama.
4. Provjeren stvarni rezultat (app pokrenut, screenshot na mobilnoj širini).
5. `deslop`, pa `pr-review` (loadout skillovi).
6. PR prema `main`, s opisom što i zašto, i linkom na zadatak iz TASKS.md.
