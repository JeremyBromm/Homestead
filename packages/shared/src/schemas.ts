/**
 * Runtime checks for saved games (and later, API input). Objects are strict, so a field added
 * to `types.ts` but not here fails the round-trip tests instead of being silently dropped.
 */
import { z } from 'zod';
import type { GameState } from './types';

const id = z.string().min(1);
const cents = z.int();
const amount = z.int().nonnegative();
const month = z.int().nonnegative();
const obj = z.strictObject;

const skill = z.enum(['carpentry', 'gardening', 'animals', 'mechanic', 'finance', 'cooking']);
const kind = z.enum([
  'house',
  'cabin',
  'barn',
  'shop',
  'green',
  'garden',
  'orchard',
  'coop',
  'bees',
  'cattle',
  'pond',
  'well',
  'solar',
]);
const product = z.enum(['eggs', 'produce', 'apples', 'honey', 'beef']);
const supply = z.enum(['feed', 'hay']);
const rate = z.enum(['build', 'outbuild']);
const season = z.enum(['all', 'eggs', 'gh', 'grow', 'summer', 'fall', 'oct']);
const rotation = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);

const split = z.discriminatedUnion('type', [
  obj({ type: z.literal('equal'), walletIds: z.array(id) }),
  obj({ type: z.literal('incomeShare'), walletIds: z.array(id) }),
  obj({ type: z.literal('percent'), shares: z.array(obj({ walletId: id, bps: amount })) }),
  obj({
    type: z.literal('usage'),
    shares: z.array(obj({ walletId: id, units: z.number().nonnegative() })),
  }),
]);
const payer = z.discriminatedUnion('type', [
  obj({ type: z.literal('wallet'), walletId: id }),
  obj({ type: z.literal('split'), split }),
]);

const template = obj({
  id,
  name: z.string(),
  kind,
  desc: z.string(),
  footprint: obj({ w: z.number().positive(), h: z.number().positive() }),
  price: z.discriminatedUnion('type', [
    obj({ type: z.literal('fixed'), cost: amount }),
    obj({
      type: z.literal('perSqft'),
      sqft: z.number().positive(),
      rate,
      finishBps: z.int().positive(),
      roofBps: z.int().positive().optional(),
      porch: obj({ sqft: z.number().positive(), rate }).optional(),
    }),
  ]),
  upkeep: amount,
  hoursPerWeek: z.number().nonnegative(),
  skill: skill.optional(),
  produces: obj({
    item: product,
    qtyPerMonth: z.number().nonnegative(),
    season,
    matureMonths: month.optional(),
  }).optional(),
  consumes: obj({ item: supply, qtyPerMonth: z.number().nonnegative() }).optional(),
  savings: amount.optional(),
  design: obj({
    stories: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    roofColor: z.string(),
    roofStyle: z.enum(['gable', 'hip', 'flat']).optional(),
    siding: z.string().optional(),
    porch: z.boolean().optional(),
  }).optional(),
});

const item = obj({
  id,
  templateId: id,
  x: z.int(),
  y: z.int(),
  rotation,
  builtMonth: month,
  ownerWalletId: id,
  upkeepPayer: payer.optional(),
  paidBy: z.array(obj({ walletId: id, amount: cents })).optional(),
});

const wallet = obj({
  id,
  owner: z.discriminatedUnion('type', [
    obj({ type: z.literal('common') }),
    obj({ type: z.literal('household'), householdId: id }),
    obj({ type: z.literal('person'), personId: id }),
  ]),
  balance: cents,
});

const price = obj({ label: z.string(), unit: z.string(), price: z.int().positive() });

const modifier = obj({
  id,
  label: z.string(),
  monthsLeft: z.int().positive(),
  effect: z.discriminatedUnion('type', [
    obj({
      type: z.literal('output'),
      target: z.union([kind, z.literal('food')]),
      mult: z.number().nonnegative(),
    }),
    obj({ type: z.literal('hours'), personId: id, mult: z.number().nonnegative() }),
  ]),
});

const ledgerLine = obj({
  walletId: id,
  amount: cents,
  label: z.string(),
  category: z.enum([
    'income',
    'sales',
    'savings',
    'feed',
    'upkeep',
    'loan',
    'tax',
    'expense',
    'purchase',
    'refund',
    'transfer',
    'event',
  ]),
  sourceId: id.optional(),
});

export const gameStateSchema = obj({
  version: z.literal(1),
  name: z.string(),
  mode: z.enum(['plan', 'challenge']),
  difficulty: z.enum(['easy', 'normal', 'hard']),
  moneyMode: z.enum(['common', 'household', 'mixed']),
  month,
  startYear: z.int(),
  plot: obj({
    acres: z.number().positive(),
    photo: obj({ assetKey: z.string(), opacity: z.number().min(0).max(1) }).optional(),
  }),
  items: z.array(item),
  customTemplates: z.array(template),
  people: z.array(
    obj({
      id,
      name: z.string(),
      age: z.number().nonnegative(),
      relationship: z.string().optional(),
      householdId: id,
      skills: z.partialRecord(skill, z.number().nonnegative()),
      hoursPerWeek: z.number().nonnegative(),
    }),
  ),
  households: z.array(obj({ id, name: z.string() })),
  wallets: z.array(wallet),
  incomeStreams: z.array(
    obj({
      id,
      personId: id,
      name: z.string(),
      amount,
      frequency: z.enum(['weekly', 'biweekly', 'monthly', 'annual']),
      startMonth: month,
      endMonth: month.optional(),
      annualRaiseBps: amount,
      contribution: z.discriminatedUnion('type', [
        obj({ type: z.literal('percent'), bps: amount.max(10_000) }),
        obj({ type: z.literal('fixed'), amount }),
      ]),
    }),
  ),
  expenses: z.array(
    obj({
      id,
      name: z.string(),
      amount,
      frequency: z.enum(['monthly', 'annual']),
      startMonth: month,
      endMonth: month.optional(),
      payer,
    }),
  ),
  loans: z.array(
    obj({
      id,
      name: z.string(),
      type: z.enum(['mortgage', 'land', 'equipment', 'construction', 'personal']),
      principal: amount,
      balance: amount,
      payment: amount,
      aprBps: amount,
      termMonths: z.int().positive(),
      startMonth: month,
      borrowerWalletId: id,
      cosignerIds: z.array(id),
    }),
  ),
  market: obj({
    eggs: price,
    produce: price,
    apples: price,
    honey: price,
    beef: price,
    feed: price,
    hay: price,
    build: price,
    outbuild: price,
  }),
  modifiers: z.array(modifier),
  pendingEvent: obj({
    eventId: id,
    severity: z.number().positive(),
    personId: id.optional(),
  }).nullable(),
  log: z.array(obj({ month, text: z.string(), lines: z.array(ledgerLine).optional() })),
  history: z.array(obj({ month, balances: z.record(id, cents) })),
  nextId: z.int().positive(),
  rngState: z.int().nonnegative(),
});

// Fails to type-check if the schema and the types drift apart.
type Parsed = z.infer<typeof gameStateSchema>;
type Matches = [Parsed] extends [GameState] ? ([GameState] extends [Parsed] ? true : never) : never;
export const schemaMatchesTypes: Matches = true;
