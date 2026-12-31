import { defineConfig, devices } from '@playwright/test';

/** Smoke tests run against the built app, which is where offline support exists. */
export default defineConfig({
  testDir: 'e2e',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:4173',
    // The Edge that comes with Windows, so nothing extra is downloaded.
    // Elsewhere, set E2E_CHANNEL=chrome.
    channel: process.env.E2E_CHANNEL ?? 'msedge',
  },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
});
