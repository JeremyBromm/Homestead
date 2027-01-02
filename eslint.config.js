import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/generated/**', 'prototype/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // The sim must be deterministic.
    files: ['packages/sim/src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded Rng passed in.' },
        { object: 'Date', property: 'now', message: 'Time comes from GameState.month.' },
      ],
      'no-restricted-globals': ['error', 'Date', 'window', 'document', 'fetch', 'localStorage'],
    },
  },
);
