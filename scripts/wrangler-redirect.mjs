// After `pnpm build` in the repo root: points `wrangler deploy` run in the
// root (Cloudflare Workers Builds runs `npx wrangler deploy` there) at the
// Worker config the Cloudflare Vite plugin wrote for apps/web. Without it,
// Wrangler stops with "detection logic has been run in the root of a workspace".
import { mkdirSync, writeFileSync } from 'node:fs'

mkdirSync('.wrangler/deploy', { recursive: true })
writeFileSync('.wrangler/deploy/config.json', JSON.stringify({ configPath: '../../apps/web/dist/server/wrangler.json' }))
