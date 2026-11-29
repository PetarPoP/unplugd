# 1v1 duel games

A duel (T44) is the same for every game: one per pair per challenge day,
sent from `/duel/$friendId`, accepted or declined on Home. Money for duels
in staked challenges is T51.
Duels are only for free play inside a challenge's crew; a game here is never
offered when someone starts a challenge (`/challenge/new`).

A game adds four things around that duel:

| Where | What |
| --- | --- |
| `src/lib/games/types.ts` | its id in `DUEL_GAMES`, its member of `GameResult` |
| `src/lib/games/<game>.ts` | its rules, as pure functions, with tests |
| `src/lib/games/registry.tsx` | how the screens show it (`GAME_SCREENS`) |
| `src/server/games/index.ts` | what the server does around the duel (`SERVER_GAMES`) |

## Adding a game

1. Add the id to `DUEL_GAMES` and a member to `GameResult`, with
   `game: '<id>'`, `winner` and whatever the result screen needs.
2. Write the rules in `src/lib/games/<id>.ts` with a test next to it. The
   server and the screens both import them.
3. Server: add an entry to `SERVER_GAMES`.
   - `prepare(options)` runs before the duel is stored. It checks the
     sender's options and throws an error code to refuse. It returns what to
     store once the duel row exists (its own tables, in a new migration).
   - `resolve(duels, ctx)` stores the result of the game's accepted duels
     with `setDuelResult` once it is known. It runs whenever Home loads the
     crew's duels, and must skip other games.
   - A game played in the app also gets its own server functions (see
     `src/server/wiki/api.ts`), each checking the session and that the
     player is in the duel.
4. Screens: add an entry to `GAME_SCREENS`: icon, name, rules, the inbox
   text, the line while it waits and the score line. Add `options` for
   choices on the duel screen, and `play` for a game played on its own page
   (a route under `src/routes/`).
5. Texts in `en.ts` and every other language; error codes the server
   throws go in `duel.errors` (sending) or the game's own `errors`.

## The games

- `sot`, screen time: decided by both phones' day reports
  (`src/lib/games/sot.ts`, `src/server/db/duels.ts`).
- `wiki`, the wiki race (T47): the same start and target Wikipedia article
  for both, in the language the sender picks. Both press Ready and start
  together; every click goes to the server, which checks that the link is on
  the article the player is on (`src/server/wiki/`), and only links the
  viewer shows count (`WIKI_FURNITURE_CLASSES` in `wiki.ts` is shared by
  both). First one to the target wins; same second: fewer clicks; the
  result waits `SETTLE_SLACK_S` for clicks still being written. Articles are
  shown in our own viewer (`src/components/WikiArticle.tsx`): sanitized, no
  images, only article links clickable, with the CC BY-SA attribution and a
  source link.
