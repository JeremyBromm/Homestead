import { describe, expect, it } from 'vitest';
import {
  applyAction,
  calcMonth,
  createGame,
  createRng,
  createSampleGame,
  describeEvent,
  loadGame,
  saveGame,
  type Action,
  type GameState,
} from '../src';
import { clone } from './helpers';
import { loadPrototype } from './prototypeOracle';

const ok = (s: GameState, a: Action) => {
  const result = applyAction(s, a, createRng(s.rngState));
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};
const reload = (s: GameState) => {
  const result = loadGame(saveGame(s));
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};

const options = {
  name: 'New place',
  acres: 8,
  cash: 1_000_000,
  mode: 'plan',
  difficulty: 'hard',
  moneyMode: 'mixed',
  startYear: 2030,
  seed: 5,
} as const;

/** The sample after a bit of everything, so a save holds every kind of data. */
function busyGame(): GameState {
  let s = createSampleGame(3);
  const [common, parents, young] = s.wallets.map((w) => w.id);
  const [dad] = s.people.map((p) => p.id);
  const actions: Action[] = [
    { type: 'setCash', walletId: common!, balance: 50_000_000 },
    {
      type: 'designBuilding',
      name: 'Loft',
      kind: 'cabin',
      stories: 2,
      width: 20,
      depth: 16,
      finishBps: 13_500,
      roofColor: '#4f5a63',
    },
  ];
  s = { ...s, mode: 'plan' };
  for (const a of actions) s = ok(s, a);
  s = ok(s, {
    type: 'place',
    templateId: s.customTemplates[0]!.id,
    x: 20,
    y: 20,
    ownerWalletId: young!,
    payer: { type: 'split', split: { type: 'equal', walletIds: [common!, parents!] } },
    upkeepPayer: {
      type: 'split',
      split: { type: 'usage', shares: [{ walletId: young!, units: 1.5 }] },
    },
  });
  s = ok(s, { type: 'rotate', itemId: s.items.at(-1)!.id });
  s = ok(s, {
    type: 'updatePerson',
    personId: dad!,
    changes: { ownWallet: true, relationship: 'Father' },
  });
  s = ok(s, {
    type: 'setExpense',
    expense: {
      name: 'Internet',
      amount: 9_000,
      frequency: 'monthly',
      startMonth: 0,
      endMonth: 40,
      payer: {
        type: 'split',
        split: { type: 'incomeShare', walletIds: [parents!, young!] },
      },
    },
  });
  s = ok(s, { type: 'takeLoan', loanType: 'equipment', amount: 2_000_000, cosignerIds: [dad!] });
  s = { ...s, mode: 'challenge', plot: { ...s.plot, photo: { assetKey: 'bg', opacity: 0.9 } } };
  s.pendingEvent = { eventId: 'injury', severity: 1, personId: dad! };
  s = ok(s, { type: 'resolveEvent', choice: 0 });
  return s;
}

/** Plays on, answering events with the last choice. */
function play(s: GameState, months: number) {
  for (let m = 0; m < months; m++) {
    s = ok(s, { type: 'advanceMonth' });
    if (s.pendingEvent) {
      s = ok(s, { type: 'resolveEvent', choice: describeEvent(s)!.choices.length - 1 });
    }
  }
  return s;
}

describe('save and load', () => {
  it('gives back an identical game, including mid-event', () => {
    let s = busyGame();
    expect(reload(s)).toEqual(s);
    for (let m = 0; m < 30; m++) {
      s = ok(s, { type: 'advanceMonth' });
      expect(reload(s), `month ${m}`).toEqual(s);
      if (s.pendingEvent) s = ok(s, { type: 'resolveEvent', choice: 0 });
    }
  });

  it('plays on the same after a reload', () => {
    const s = busyGame();
    expect(play(reload(s), 24)).toEqual(play(s, 24));
  });

  it('explains why a bad save cannot be opened', () => {
    const good = createSampleGame(1);
    const reason = (text: string) => {
      const result = loadGame(text);
      return result.ok ? 'loaded' : result.reason;
    };
    const broken = (change: (s: GameState) => void) => {
      const s = clone(good);
      change(s);
      return reason(saveGame(s));
    };
    expect(reason('{oops')).toMatch(/cannot be read/);
    expect(reason('null')).toMatch(/not a Homestead save/);
    expect(reason(JSON.stringify({ ...good, version: 2 }))).toMatch(/newer version/);
    expect(broken((s) => (s.wallets[0]!.balance = 1.5))).toMatch(/wallets\.0\.balance/);
    expect(broken((s) => (s.items[0]!.ownerWalletId = 'gone'))).toMatch(/unknown wallet/);
    expect(broken((s) => (s.items[0]!.templateId = 'castle'))).toMatch(/unknown building/);
    expect(broken((s) => s.wallets.shift())).toMatch(/common fund/);
    expect(broken((s) => Object.assign(s, { extra: 1 }))).toMatch(/damaged/);
  });
});

describe('the sample homestead', () => {
  it("has the prototype's cash, buildings and monthly total", () => {
    const sample = createSampleGame(1);
    const proto = loadPrototype().sample();
    expect(sample.wallets[0]!.balance).toBe(proto.cash * 100);
    expect(sample.items.map((i) => [i.templateId, i.x, i.y])).toEqual(
      proto.items.map((i) => [i.tid, i.x, i.y]),
    );
    expect(sample.mode).toBe('challenge');
    expect(calcMonth(sample).net).toBe(566_730);
  });

  it('sends 60% of each pay to the common fund', () => {
    const s = ok(createSampleGame(1), { type: 'advanceMonth' });
    expect(s.wallets.map((w) => w.balance)).toEqual([
      5_000_000 + 450_000 + 10_247 - 4_000 - 31_500 - 158_017,
      180_000,
      120_000,
    ]);
  });
});

describe('a new game', () => {
  it('starts empty and saves cleanly', () => {
    const s = createGame(options);
    expect(s).toMatchObject({ month: 0, people: [], items: [], rngState: 5 });
    expect(reload(s)).toEqual(s);
  });

  it('carries over the family, incomes, designs and prices, but no money or buildings', () => {
    let old = busyGame();
    old = ok(old, { type: 'setMarketPrice', key: 'eggs', price: 700 });
    const s = createGame({ ...options, from: old });
    expect(s.people).toEqual(old.people);
    expect(s.households).toEqual(old.households);
    expect(s.customTemplates).toEqual(old.customTemplates);
    expect(s.market.eggs.price).toBe(700);
    expect(s.incomeStreams).toHaveLength(4);
    expect(s.wallets.map((w) => w.balance)).toEqual([1_000_000, 0, 0, 0]);
    expect([s.items, s.loans, s.expenses, s.modifiers]).toEqual([[], [], [], []]);
    expect(reload(s)).toEqual(s);
    // New ids must not collide with the carried ones.
    const next = ok(s, { type: 'place', templateId: 'well', x: 0, y: 0 });
    expect(reload(next)).toEqual(next);
  });

  it('restarts incomes with the raises already earned', () => {
    const old = createSampleGame(1);
    const [first, second] = old.incomeStreams;
    first!.annualRaiseBps = 1_000;
    second!.endMonth = 10;
    old.month = 25;
    const s = createGame({ ...options, from: old });
    expect(s.incomeStreams[0]).toMatchObject({ amount: 423_500, startMonth: 0 });
    expect(s.incomeStreams.map((x) => x.id)).not.toContain(second!.id);
  });
});

it('opens a design saved before roof styles, siding and porches', () => {
  const s = busyGame();
  const old = clone(s);
  for (const t of old.customTemplates) {
    t.design = { stories: t.design!.stories, roofColor: t.design!.roofColor };
    if (t.price.type === 'perSqft') delete t.price.roofBps;
  }
  expect(reload(old)).toEqual(old);
});
