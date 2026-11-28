// Separate from vite.config.ts so unit tests do not load the TanStack
// Start plugins.
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
