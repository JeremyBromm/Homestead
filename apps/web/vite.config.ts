import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { offline } from './plugins/offline.ts';

export default defineConfig({
  plugins: [react(), offline()],
  server: { port: 5173, strictPort: true },
  // e2e/ belongs to Playwright.
  test: { environment: 'jsdom', include: ['test/**/*.test.{ts,tsx}'] },
});
