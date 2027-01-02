# Homestead — project guide for Claude Code

A mobile-first game where a family plans, builds and runs a homestead or family farm on a real or made-up plot of land. It has a planning sandbox, a challenge mode with difficulty levels, and co-op multiplayer where each family member has a role.

Read `docs/GAME_DESIGN.md` before making design decisions. `prototype/index.html` is the original single-file prototype. Use it as a reference for game rules, starting numbers and feel, not as code to copy.

## Stack

- **Monorepo:** pnpm workspaces + Turborepo, TypeScript everywhere, strict mode.
- `packages/sim`: the game engine. Pure TypeScript with no UI, no network and no `Math.random` (use a seeded RNG passed in). Given a state and an action, it returns the new state and its events. Everything else depends on it, and it must have strong unit tests (Vitest).
- `packages/shared`: types, zod schemas, the content catalog (buildings, crops, animals, events, skills) as data files.
- `apps/web`: React + Vite PWA. Installable on phones, works offline for single-player.
  - 2D map: PixiJS (via `@pixi/react`), touch-first (drag, pinch, long-press).
  - 3D view: React Three Fiber + drei, used for the walk-around / fly-over view, the building designer and showcase moments (finished build, harvest, seasons). 2D and 3D render the **same sim state**; switching views never changes the game.
  - State: Zustand for UI state; the sim state lives in one store fed by sim actions.
- `apps/api`: NestJS + Prisma. Postgres for local dev; Azure SQL or Azure Postgres in production. Accounts, saved games, multiplayer rooms, AI calls.
  - Real-time multiplayer: Socket.IO behind NestJS gateways for now. The server is authoritative: clients send actions, and the server runs `packages/sim` and broadcasts the results.
  - AI: Claude API called **only from the server** (never ship a key to the client). Used for market prices (with web search), the "game master" that writes events, and an in-game advisor. Cache prices per region per day.
- Hosting: Azure Static Web Apps (web) + Azure App Service or Container Apps (api).
- Native app stores later via Capacitor, wrapping the same web app.

## Rules for working in this repo

- Game rules and numbers live in `packages/shared/content/*.ts` as data, not inside components.
- Every sim change gets a test. Run `pnpm test` before saying something is done.
- Money is stored as integer cents. Never use floats for money.
- Mobile first: design for a 390×844 portrait screen and 44px touch targets, then scale up.
- 60fps target on a mid-range phone. The 3D view must have a low-quality setting and must not load until it's opened (lazy import).
- 3D models are built in code from simple low-poly shapes, with no model files, and repeated items (trees, fence posts, crops) are instanced.
- Import nothing under `apps/web/src/view3d` except through the lazy loader (`View3DLoader.tsx`), so three.js is only downloaded when 3D is asked for.
- Don't add a dependency without saying why in the PR or commit message.
- Code and work items live on GitHub: one GitHub Issue per task, a branch per issue (`feat/123-short-name`), and a pull request that closes the issue. Use the `gh` CLI. CI/CD runs on GitHub Actions.

## Commands (fill in as they're created)

- `pnpm dev`: run the web app
- `pnpm dev:api`: build and run the API on http://localhost:3000 (`/health` to check it)
- `pnpm build`: production build of the web app and the API
- `pnpm test`: all tests except the browser ones
- `pnpm test:db`: API tests against a real Postgres, set by `DATABASE_URL` in `apps/api/.env` (copy `.env.example`)
- `pnpm test:rules`: Firestore security rules on the emulator (needs Java; CI runs it)
- `pnpm e2e`: build the app and run the Playwright smoke test (uses the installed Edge)
- `pnpm lint`: lint and type-check
- `pnpm format`: Prettier over `apps/` and `packages/`
