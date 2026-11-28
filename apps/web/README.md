# apps/web

TanStack Start + Tailwind v4. Za sada samo dizajn s lažnim podacima
(`src/lib/mock.ts`), bez Solane.

```sh
pnpm install
pnpm dev        # http://localhost:3000 (i na mreži, za mobitel)
```

| Ruta | Ekran |
| --- | --- |
| `/` | Start |
| `/home` | Početna (na širokom ekranu desktop layout) |
| `/izazov/novi` | Novi SOT izazov |
| `/pool` | Pool s prijateljima |
| `/modovi` | Gamemodovi |
| `/statistika` | Statistika |
| `/izazovi/$friendId` | Izazovi prijatelja (npr. `/izazovi/marko`) |

- Boje i fontovi su tokeni u `src/styles.css` (`bg-canvas`, `text-muted`,
  `bg-lime`, `font-display`...). Ne piši hex vrijednosti u komponente.
- Zajedničke komponente: `src/components/ui.tsx`, ikone u
  `src/components/icons.tsx`, donja navigacija u `BottomNav.tsx`.
- Iznosi su `bigint` (`src/lib/solana/amount.ts`), i u mock podacima.
- `src/routeTree.gen.ts` generira TanStack Router, ne uređuj ga ručno.
