# First prompt to paste into Claude Code

Read CLAUDE.md, docs/GAME_DESIGN.md and prototype/index.html. Then plan Phase 1 ("Engine + 2D parity") before writing code:

1. Propose the monorepo layout and the packages you'll install, with one line each on why.
2. Write the TypeScript types for the core sim state: plot, placed items, building templates, people, households, wallets (common / household / person), income streams with contribution rules, expenses with payer and split rules, loans, market prices, modifiers, event log. Money in integer cents.
3. List the sim actions (place, move, rotate, remove, design building, add person, set income, take loan, pay off loan, advance month, resolve event choice) and what each one changes.
4. Break Phase 1 into small, testable steps I can review one at a time.

Stop after the plan and wait for my go-ahead. Then build step 1 only: scaffold the monorepo, add `packages/sim` with the types, a seeded RNG, and `advanceMonth` that matches the prototype's money math (including per-person outside income and common vs household wallets), with Vitest tests.
