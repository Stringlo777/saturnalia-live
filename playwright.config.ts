import { defineConfig } from '@playwright/test';

// Las pruebas corren contra el servidor local (WebSocket): no gastan cuota de Supabase.
export default defineConfig({
  testDir: 'tests', timeout: 90_000, workers: 1, retries: 0,
  use: { baseURL: 'http://localhost:5199', headless: true, viewport: { width: 390, height: 800 }, browserName: (process.env.PW_BROWSER as 'chromium' | 'firefox' | 'webkit') || 'chromium' },
  webServer: { command: 'npm run build && node server/local.mjs', env: { PORT: '5199' }, url: 'http://localhost:5199/host', reuseExistingServer: true, timeout: 120_000 },
});
