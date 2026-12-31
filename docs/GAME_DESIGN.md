# Homestead — game design

## Pitch

Take a piece of land (a real aerial photo, a real-estate listing screenshot, or a made-up plot), then plan, build and run a family compound or farm over the years. Enter your real family, with their names, ages, skills, time and income, and work together to keep it running.

## Modes

1. **Planning (sandbox).** No random events. Lay out the land, design buildings, test budgets and financing. Shows a funding gap rather than blocking you.
2. **Challenge.** Time moves month by month. Events and opportunities arrive. Difficulty (Easy / Normal / Hard / Custom) controls event frequency, severity, starting conditions, price swings and how much the bank will lend.
3. **Co-op multiplayer.** A shared homestead. Each player is a family member with a role, their own money and their own tasks. Can be played asynchronously (turn-based by month, everyone confirms), with an optional live session.

## Land

- Sources: made-up plot (acres + shape), uploaded photo or screenshot, satellite map later (check licensing for Azure Maps / Mapbox imagery).
- Scale calibration: the player draws a line over something of known length (a road, a fence) and enters its length.
- Land features: slope, soil quality, water, existing trees, existing buildings, road access, flood zone. Players can paint these onto a photo.
- The plot can grow (buying a neighbor's land).

## Building and design

- Catalog: homes, cabins, barns, shops, greenhouses, garden beds, orchards, coops, beehives, pasture, ponds, wells, septic, solar, fencing, driveways, roads.
- **Building designer:** footprint, stories, roof style and color, siding, finish level, rooms (bedrooms, baths), porches. Cost is built up from components priced by the market (per-sq-ft rates, materials). Later: room-by-room floor plans.
- **3D:** the designer always has a 3D preview. The map has a 2D/3D toggle. In 3D you can orbit, fly over, see seasons and time of day, and watch buildings get built in stages.
- Construction takes time and labor, not just money: projects have phases (site prep, foundation, framing, roof, finish) and can be DIY (family labor + skills) or contracted (more money, less time).

## Family

- Each person has: name, age, relationship, household they belong to, skills (with levels), hours available per week by season, outside job and income, preferences.
- Skills: carpentry, gardening, animals, mechanic, finance, cooking, plus more later (electrical, plumbing, sales, teaching). Skills raise output and lower costs, and grow with use.
- Kids age every year; skills and available hours change with age. New family members can arrive (marriages, births).
- Chores and projects are assigned to people. Too few hours means lower output, delays and morale issues.

## Money

All money is in integer cents.

### Wallets

- **Common fund:** the homestead's shared account.
- **Household wallets:** one per household (for example, the parents; a married son and his wife). Optionally one per individual.
- Each game is set up as **Common**, **Individual/Household**, or **Mixed** (the default).

### Income

- Every person can have their own **outside income** (amount, frequency, start/end dates, raises).
- Each income stream has a **contribution rule**: a % or fixed amount goes to the common fund, the rest to the person's household wallet.
- Homestead income (eggs, produce, beef, rent from a cabin, events) goes to the wallet of whoever owns that enterprise. By default that's the common fund.

### Expenses

- Every recurring expense and purchase has a **payer**: common, a household, a person, or a **split** (equal, by income share, by custom %, by usage).
- Built things have an **owner** (common or a household). Ownership decides who gets the income, who pays upkeep and property tax, and what happens if someone leaves.

### Loans and settlement

- **Loans:** mortgage, land, equipment, construction (draw-based), personal. Each has a borrower wallet, optional co-signers, a rate, a term and amortization. Credit limits depend on income and existing debt (debt-to-income).
- **Settlement:** shows who owes whom when one wallet covers another's share. Players can settle up or let it carry over.

### Taxes and reports

- **Property tax:** annual or semi-annual, based on assessed value (land + improvements) × the local rate. The assessment goes up when you build.
- **Reports:** monthly statement per wallet, net worth, cash-flow chart, and budget vs actual.

## Market

- Prices for outputs (eggs, produce, fruit, honey, meat, hay) and inputs (feed, seed, lumber, concrete, labor, construction per sq ft), by region.
- The server fetches current regional prices with the Claude API + web search, validates them against sane ranges, caches them, and shows the sources.
- Prices can drift during play (seasonal swings; a shock on Hard).

## Time and simulation

- Monthly turns; seasons drive crops, animals, weather and chores.
- Crops: planting windows, growth time, yield affected by water, soil, weather and labor. Trees take years to bear.
- Animals: feed, housing, health, breeding, products.
- Equipment: wears out and needs maintenance.

## Events (challenge mode)

- Content-driven event cards: conditions (what must exist), weight by difficulty, choices with effects (cash, modifiers for N months, labor, morale, relationships).
- Bad: hail, drought, predators, pump failure, storms, injury, truck breakdown, price crash, interest rate rise.
- Good: farmers market booth, wholesale order, grant, bumper crop, neighbor's land for sale, a relative moves in to help.
- **AI game master:** optionally generates new events tailored to the family and layout, always run through the same effect schema and value limits.

## Multiplayer roles

- Examples: Farm lead, Builder, Animal keeper, Gardener, Treasurer, Kids' chores.
- Each role has its own task list, its own view of the money it can spend, and approvals. For example, a purchase over $X from the common fund needs a second family member's approval.
- Notifications when it's your turn, when an event needs a decision, or when a project needs hands.

## Build phases

1. **Engine + 2D parity:** monorepo, `packages/sim` with today's prototype rules, 2D Pixi map, build/move/rotate, family, money with wallets and per-person income, loans, local save. Tests for sim math.
2. **3D:** the R3F view of the same state, the 3D building designer, low-poly asset set, quality settings.
3. **Accounts + cloud saves:** NestJS API, auth, saved games, server-side AI pricing.
4. **Challenge depth:** event content system, seasons, crops/animals, construction phases, difficulty tuning.
5. **Multiplayer:** rooms, invites, roles, approvals, async turns.
6. **Polish + store release:** audio, onboarding, Capacitor builds.
