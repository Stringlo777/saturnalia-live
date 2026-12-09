import { defineConfig } from '@playwright/test';

// Las pruebas corren contra el servidor local (WebSocket): no gastan cuota de Supabase.
// PW_PORT permite correr varias copias del repo a la vez sin reutilizar el servidor de otra.
const PORT = process.env.PW_PORT || '5199';

export default defineConfig({
  testDir: 'tests', timeout: 90_000, workers: 1, retries: 0,
  use: { baseURL: `http://localhost:${PORT}`, headless: true, viewport: { width: 390, height: 800 }, browserName: (process.env.PW_BROWSER as 'chromium' | 'firefox' | 'webkit') || 'chromium' },
  webServer: { command: 'npm run build && node server/local.mjs', env: { PORT }, url: `http://localhost:${PORT}/host`, reuseExistingServer: true, timeout: 120_000 },
});
