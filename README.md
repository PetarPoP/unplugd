# unplugd

**Uloži. Odloži mobitel. Izađi s ekipom.**

unplugd je web aplikacija (PWA) u kojoj uložiš novac kao obećanje da
nećeš previše koristiti mobitel. Postaviš dnevni limit. Ako ga
prekoračiš, dio tvog uloga ide u zajednički pool s prijateljima. Iz tog
poola ekipa plaća izlet ili izlazak, na primjer vikend na Hvaru.

Tko se drži limita, dobije svoj novac natrag. Tko ne, časti ekipu.

## Kako radi (SOT mod)

SOT (*screen-on time*) je za sada jedini mod.

1. Napraviš izazov: **dnevni limit** (npr. 3 h), **ulog** (npr. 50 USDC),
   **trajanje** (npr. 14 dana) i **za što skupljate** (npr. "Vikend na Hvaru").
2. Ulog se zaključa u escrowu na Solani. Igraš sam (**Solo**) ili
   pozoveš ekipu linkom (**Ekipa**, npr. `unplugd.app/j/7KQ2-HVR`).
3. Svaki dan se tvoje vrijeme na ekranu usporedi s limitom.
   - Unutar limita: ništa se ne događa, niz raste.
   - Preko limita: gubiš `ulog / broj dana` (50 / 14 = 3,57 USDC), i
     taj iznos ide u pool.
4. Na kraju izazova dobiješ natrag ono što nisi izgubio.
5. Kad pool dosegne cilj, ekipa glasanjem odobri isplatu za izlazak.

Primjer iz dizajna: 4 igrača, 14 dana, pool je na 185 od 600 USDC.
Marko je 6 dana bio preko limita i ubacio 64,30 USDC.

### Ekrani (vidi `design/`)

Start · Početna (preostalo vrijeme danas, ekipa danas, pool) · Novi SOT
izazov · Pool s prijateljima · Gamemodovi · Statistika · Izazovi
prijatelja (1 na 1 dvoboj) · Desktop početna.

### Gamemodovi

- **SOT** (aktivan): dnevni limit i ulog, solo ili ekipa.
- **SOT dvoboj**: isti limit za oba igrača, 1 na 1, tko izgubi plaća u pool.
- Još modova dolazi kasnije (u dizajnu su prazna mjesta).

## Zašto web3

- Novac ne drži aplikacija ni neka osoba, nego program na Solani
  (escrow). Pravila isplate su javna i ista za sve.
- Pool je zajednički račun ekipe. Isplata traži većinu glasova.
- Solana ima niske naknade i brze transakcije, a USDC je stabilan, pa
  ulog ne skače s cijenom kripta.

Za hackathon sve radi na **devnetu** s testnim USDC-om.

## Instalacija za korisnike

unplugd nije u Play Storeu ni App Storeu. Instalira se kao **PWA**:
otvori stranicu u browseru, pa "Dodaj na početni zaslon" (Chrome na
Androidu, Safari na iOS-u).

## Arhitektura

```
 PWA (TanStack Start, React)
   │  @solana/kit + Wallet Standard (Phantom, Solflare, MWA na Androidu)
   ▼
 Solana devnet ── program `unplugd` (Anchor)
   ▲               Pool, Challenge, Participant, vaultovi (PDA)
   │
 Server funkcije (TanStack Start)
   └─ oracle: prima dnevni SOT, potpisuje `report_day`
```

Detalji o konvencijama su u [AGENTS.md](AGENTS.md), a zadaci u
[TASKS.md](TASKS.md).

## Razvoj

Prije bilo čega instaliraj **loadout** (vidi AGENTS.md, §0). Svaki
zadatak radi se na svojoj grani.

```sh
pnpm install
pnpm dev            # web app
anchor build        # program
anchor test         # testovi programa
pnpm codegen        # Codama klijent iz IDL-a
```

(Skripte se dodaju kroz zadatke T01 i T02 u TASKS.md.)

## Otvorena pitanja i rizici

### 1. Kako dobiti SOT? (najveći rizik, još nije odlučeno)

PWA **ne može** pročitati vrijeme na ekranu. Browser na Androidu ni na
iOS-u ne daje pristup Screen Time ni Digital Wellbeing podacima. Mogućnosti:

| Opcija | Kako | Prednosti | Mane |
| --- | --- | --- | --- |
| A. Screenshot | Korisnik svaki dan uploada screenshot Screen Time / Digital Wellbeing ekrana, AI vision izvuče minute | radi na oba OS-a, brzo za napraviti | može se lažirati, dosadno svaki dan |
| B. Automatizacija | iOS Shortcuts ili Android MacroDroid / Tasker šalje webhook kad se mobitel otključa ili zaključa | skoro automatski | teško postaviti, korisnik je može ugasiti |
| C. Companion APK | mala Android aplikacija (UsageStatsManager), sideload, ne Play Store | točni podaci | samo Android, više posla |
| D. Ekipa potvrđuje | uz A, ekipa može osporiti nečiji dan | socijalni pritisak, jeftino | subjektivno |

Za demo je najrealnije **A + D**. Odluka se još dogovara (zadatak T08).

Posljedica bilo koje opcije: podatak dolazi izvan lanca, pa backend
(oracle) potpisuje rezultat. Sustav **nije trustless**: korisnik mora
vjerovati oracleu. To treba reći na prezentaciji.

### 2. Ostali rizici

- **Varanje**: drugi mobitel, tablet, laptop. SOT mjeri samo jedan uređaj.
- **Wallet na iOS-u**: Mobile Wallet Adapter radi samo na Androidu. Na
  iOS-u PWA mora otvoriti Phantom / Solflare preko deep linka, što je
  lošije iskustvo. Alternativa je embedded wallet (npr. Privy), ali to je
  još jedna ovisnost.
- **Prijatelji bez kripta**: trebaju wallet i USDC. Za devnet napraviti
  jednostavan "dobij testni USDC" korak.
- **Vremenske zone**: što je "dan"? Predlažemo lokalnu ponoć igrača
  zapisanu pri izazovu.
- **Pravno**: s pravim novcem ovo može izgledati kao klađenje ili
  čuvanje tuđeg novca. Zato ostajemo na devnetu.
- **Isplata poola**: tko dobiva novac za izlet? Prijedlog: većina članova
  odobri adresu primatelja (organizatora).
- **Prazan pool**: ako se svi drže limita, nema novca za izlet. To je
  uspjeh, ne greška, ali UI to treba lijepo prikazati.

## Licenca

TBD.
