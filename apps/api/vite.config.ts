import { defineConfig } from 'vitest/config';

// The game packages are TypeScript source, so they're bundled in; everything else stays external.
export default defineConfig({
  build: { ssr: 'src/main.ts', target: 'node24', sourcemap: true },
  ssr: { noExternal: [/^@homestead\//] },
  test: { include: ['test/**/*.test.ts'] },
});
