import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// Quick checks: pure logic only (money, time, permissions). Browser tests stay in tests/ (Playwright).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})
