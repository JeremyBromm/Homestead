import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile();

// Tests that need a real Postgres, so they run apart from `pnpm test`.
export default defineConfig({ test: { include: ['test/db/**/*.db.ts'], hookTimeout: 60_000 } });
