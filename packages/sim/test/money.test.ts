import { describe, expect, it } from 'vitest';
import { advanceMonth, allocate, createRng, monthlyPayment, type GameState } from '../src';
import { clone, emptyGame } from './helpers';

const step = (s: GameState) => {
  const r = advanceMonth(s, createRng(s.rngState));
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const balances = (s: GameState) => Object.fromEntries(s.wallets.map((w) => [w.id, w.balance]));

/** Common fund, two households; Cam also keeps a personal wallet. */
function family(over: Partial<GameState> = {}): GameState {
  const stream = (id: string, personId: string, amount: number, bps: number) => ({
    id,
    personId,
    name: `${id} pay`,
    amount,
    frequency: 'monthly' as const,
    startMonth: 0,
    annualRaiseBps: 0,
    contribution: { type: 'percent' as const, bps },
  });
  return emptyGame({
    households: [
      { id: 'h1', name: 'Parents' },
      { id: 'h2', name: 'Kids' },
    ],
    people: [
      { id: 'ann', name: 'Ann', age: 50, householdId: 'h1', skills: {}, hoursPerWeek: 10 },
      { id: 'bo', name: 'Bo', age: 24, householdId: 'h2', skills: {}, hoursPerWeek: 10 },
      { id: 'cam', name: 'Cam', age: 22, householdId: 'h2', skills: {}, hoursPerWeek: 10 },
    ],
    wallets: [
      { id: 'common', owner: { type: 'common' }, balance: 0 },
      { id: 'w1', owner: { type: 'household', householdId: 'h1' }, balance: 0 },
      { id: 'w2', owner: { type: 'household', householdId: 'h2' }, balance: 0 },
      { id: 'wc', owner: { type: 'person', personId: 'cam' }, balance: 0 },
    ],
    incomeStreams: [
      stream('ann', 'ann', 600_000, 6_000),
      stream('bo', 'bo', 300_000, 5_000),
      { ...stream('cam', 'cam', 100_000, 0), contribution: { type: 'fixed', amount: 25_000 } },
    ],
    ...over,
  });
}

describe('income and wallets', () => {
  it('splits each income between the common fund and the earner', () => {
    expect(balances(step(family()).state)).toEqual({
      common: 360_000 + 150_000 + 25_000,
      w1: 240_000,
      w2: 150_000,
      wc: 75_000,
    });
  });

  it('sends everything to the common fund in common mode', () => {
    expect(balances(step(family({ moneyMode: 'common' })).state)).toEqual({
      common: 1_000_000,
      w1: 0,
      w2: 0,
      wc: 0,
    });
  });

  it('honours frequency, raises and end dates', () => {
    const s = emptyGame({
      households: [{ id: 'h', name: 'H' }],
      people: [{ id: 'p', name: 'P', age: 30, householdId: 'h', skills: {}, hoursPerWeek: 0 }],
      incomeStreams: [
        {
          id: 's',
          personId: 'p',
          name: 'Job',
          amount: 100_000,
          frequency: 'biweekly',
          startMonth: 1,
          endMonth: 13,
          annualRaiseBps: 1_000,
          contribution: { type: 'percent', bps: 10_000 },
        },
      ],
    });
    const at = (month: number) => step({ ...s, month }).state.wallets[0]!.balance;
    expect(at(0)).toBe(0);
    expect(at(1)).toBe(216_667);
    expect(at(13)).toBe(238_333);
    expect(at(14)).toBe(0);
  });
});

describe('expenses and splits', () => {
  const expense = (
    split: Extract<GameState['expenses'][number]['payer'], { type: 'split' }>['split'],
  ) =>
    family({
      incomeStreams: family().incomeStreams,
      expenses: [
        {
          id: 'e',
          name: 'Internet',
          amount: 10_000,
          frequency: 'monthly',
          startMonth: 0,
          payer: { type: 'split', split },
        },
      ],
    });
  const paid = (s: GameState) =>
    step(s)
      .state.log.at(-1)!
      .lines!.filter((l) => l.category === 'expense')
      .map((l) => [l.walletId, -l.amount]);

  it('splits equally to the cent', () => {
    expect(paid(expense({ type: 'equal', walletIds: ['common', 'w1', 'w2'] }))).toEqual([
      ['common', 3_334],
      ['w1', 3_333],
      ['w2', 3_333],
    ]);
  });

  it('splits by income share', () => {
    // Households earn 600,000 and 400,000 gross.
    expect(paid(expense({ type: 'incomeShare', walletIds: ['w1', 'w2'] }))).toEqual([
      ['w1', 6_000],
      ['w2', 4_000],
    ]);
  });

  it('splits by percent and by usage', () => {
    const shares = [
      { walletId: 'w1', bps: 7_000 },
      { walletId: 'w2', bps: 3_000 },
    ];
    expect(paid(expense({ type: 'percent', shares }))).toEqual([
      ['w1', 7_000],
      ['w2', 3_000],
    ]);
    const usage = [
      { walletId: 'w1', units: 1 },
      { walletId: 'w2', units: 3 },
    ];
    expect(paid(expense({ type: 'usage', shares: usage }))).toEqual([
      ['w1', 2_500],
      ['w2', 7_500],
    ]);
  });

  it('charges an annual expense once a year', () => {
    const s = emptyGame({
      expenses: [
        {
          id: 'e',
          name: 'Insurance',
          amount: 90_000,
          frequency: 'annual',
          startMonth: 2,
          payer: { type: 'wallet', walletId: 'common' },
        },
      ],
    });
    const at = (month: number) => step({ ...s, month }).state.wallets[0]!.balance;
    expect([at(2), at(3), at(14)]).toEqual([-90_000, 0, -90_000]);
  });
});

describe('ownership', () => {
  it('gives sales to the owner and splits property tax by what each wallet owns', () => {
    const s = family({
      month: 11,
      incomeStreams: [],
      plot: { acres: 1 },
      items: [
        {
          id: 'i',
          templateId: 'well',
          x: 0,
          y: 0,
          rotation: 0,
          builtMonth: 0,
          ownerWalletId: 'w1',
        },
      ],
    });
    const lines = step(s).state.log.at(-1)!.lines!;
    const tax = lines.filter((l) => l.category === 'tax').map((l) => [l.walletId, -l.amount]);
    // (9,000 land + 12,750 improvements) × 1.1% = 239.25
    expect(tax.sort()).toEqual([
      ['common', 9_900],
      ['w1', 14_025],
    ]);
    expect(lines.find((l) => l.category === 'upkeep')).toMatchObject({
      walletId: 'w1',
      amount: -1_500,
    });
  });
});

describe('loans', () => {
  it('pays a 30-year mortgage off exactly, on schedule', () => {
    const principal = 25_000_000;
    let s = emptyGame({
      loans: [
        {
          id: 'l',
          name: 'Mortgage',
          type: 'mortgage',
          principal,
          balance: principal,
          payment: monthlyPayment(principal, 650, 360),
          aprBps: 650,
          termMonths: 360,
          startMonth: 0,
          borrowerWalletId: 'common',
          cosignerIds: [],
        },
      ],
    });
    for (let m = 0; m < 359; m++) s = step(s).state;
    expect(s.loans).toHaveLength(1);
    const last = step(s);
    expect(last.state.loans).toEqual([]);
    expect(last.events).toContainEqual({ type: 'loanPaidOff', loanId: 'l', name: 'Mortgage' });
    const finalPayment = -last.state.log.at(-1)!.lines![0]!.amount;
    expect(Math.abs(finalPayment - 158_017)).toBeLessThan(2_000);
  });
});

describe('advanceMonth', () => {
  it('does not modify the input state', () => {
    const s = family();
    const before = clone(s);
    step(s);
    expect(s).toEqual(before);
  });

  it('is refused while an event is waiting', () => {
    const s = emptyGame({ pendingEvent: { eventId: 'hail', severity: 1 } });
    expect(advanceMonth(s, createRng(1))).toMatchObject({ ok: false });
  });

  it('reports overdrawn wallets in challenge mode only', () => {
    const s = emptyGame({
      expenses: [
        {
          id: 'e',
          name: 'Bill',
          amount: 1,
          frequency: 'monthly',
          startMonth: 0,
          payer: { type: 'wallet', walletId: 'common' },
        },
      ],
    });
    expect(step(s).events.map((e) => e.type)).toEqual(['monthClosed']);
    expect(step({ ...s, mode: 'challenge' }).events.map((e) => e.type)).toContain('overdrawn');
  });
});

describe('allocate', () => {
  it('always adds back up to the total', () => {
    const rng = createRng(42);
    for (let n = 0; n < 500; n++) {
      const total = Math.floor(rng.next() * 2_000_000) - 1_000_000;
      const weights = Array.from(
        { length: 1 + Math.floor(rng.next() * 6) },
        () => 1 + rng.next() * 100,
      );
      expect(allocate(total, weights).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
});

describe('rng', () => {
  it('repeats for a seed and resumes from saved state', () => {
    const a = createRng(7);
    const b = createRng(7);
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
    expect(createRng(a.getState()).next()).toBe(a.next());
  });
});
