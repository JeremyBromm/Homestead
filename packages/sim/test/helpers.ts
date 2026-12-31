import { STARTING_MARKET, type GameState, type MarketKey, type Skill } from '../src';
import type { ProtoState } from './prototypeOracle';

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const cents = (dollars: number) => Math.round(dollars * 100);

/** An empty planning game with one common wallet. */
export function emptyGame(over: Partial<GameState> = {}): GameState {
  return {
    version: 1,
    name: 'Test farm',
    mode: 'plan',
    difficulty: 'normal',
    moneyMode: 'mixed',
    month: 0,
    startYear: 2027,
    plot: { acres: 5 },
    items: [],
    customTemplates: [],
    people: [],
    households: [],
    wallets: [{ id: 'common', owner: { type: 'common' }, balance: 0 }],
    incomeStreams: [],
    expenses: [],
    loans: [],
    market: clone(STARTING_MARKET),
    modifiers: [],
    pendingEvent: null,
    log: [],
    history: [],
    nextId: 1,
    rngState: 1,
    ...over,
  };
}

/** The same scenario as a prototype state, with everything in the common fund. */
export function fromPrototype(p: ProtoState): GameState {
  const market = clone(STARTING_MARKET);
  for (const key of Object.keys(market) as MarketKey[]) {
    market[key].price = cents(p.market[key]!.price);
  }
  return emptyGame({
    month: p.month,
    plot: { acres: p.acres },
    market,
    households: [{ id: 'h1', name: 'Family' }],
    wallets: [{ id: 'common', owner: { type: 'common' }, balance: cents(p.cash) }],
    people: p.family.map((f, i) => ({
      id: `p${i}`,
      name: f.name,
      age: f.age,
      householdId: 'h1',
      hoursPerWeek: f.hrs,
      skills: Object.fromEntries(f.skills.map((s) => [s as Skill, 1])),
    })),
    incomeStreams:
      p.family.length === 0
        ? []
        : [
            {
              id: 's1',
              personId: 'p0',
              name: 'Outside income',
              amount: cents(p.outside),
              frequency: 'monthly',
              startMonth: 0,
              annualRaiseBps: 0,
              contribution: { type: 'percent', bps: 10_000 },
            },
          ],
    customTemplates: p.custom.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind as 'house',
      desc: c.desc,
      footprint: { w: c.w, h: c.h },
      price: {
        type: 'perSqft',
        sqft: c.sqft,
        rate: c.rate,
        finishBps: Math.round(c.finish * 10_000),
      },
      upkeep: cents(c.upkeep),
      hoursPerWeek: 0,
    })),
    items: p.items.map((i) => ({
      id: `i${i.uid}`,
      templateId: i.tid,
      x: i.x,
      y: i.y,
      rotation: 0,
      builtMonth: i.built,
      ownerWalletId: 'common',
    })),
    loans: p.loans.map((l, i) => ({
      id: `l${i}`,
      name: l.name,
      type: 'personal',
      principal: cents(l.amt),
      balance: cents(l.bal),
      payment: cents(l.pay),
      aprBps: Math.round(l.apr * 100),
      termMonths: l.yrs * 12,
      startMonth: 0,
      borrowerWalletId: 'common',
      cosignerIds: [],
    })),
    modifiers: p.mods.map((m, i) => ({
      id: `m${i}`,
      label: m.label,
      monthsLeft: m.months,
      effect: m.member
        ? {
            type: 'hours',
            personId: `p${p.family.findIndex((f) => f.name === m.member)}`,
            mult: m.mult,
          }
        : { type: 'output', target: m.kind as 'food', mult: m.mult },
    })),
  });
}
