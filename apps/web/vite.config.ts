import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    // The app runs as a Cloudflare Worker (wrangler.jsonc); dev and preview use the
    // same runtime. Vitest runs the plain Node build.
    ...(process.env.VITEST ? [] : [cloudflare({ viteEnvironment: { name: 'ssr' } })]),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
  // .env lives in the repo root, next to .env.example.
  envDir: '../..',
  // `pnpm preview` behind a tunnel, to test the PWA on a phone over HTTPS.
  preview: {
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app'],
  },
})
