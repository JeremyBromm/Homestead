import { describe, expect, it } from 'vitest';
import {
  applyAction,
  calcMonth,
  createRng,
  type Action,
  type GameState,
  type IncomeStream,
  type Payer,
} from '../src';
import { clone, emptyGame } from './helpers';

const act = (s: GameState, a: Action) => {
  const before = clone(s);
  const result = applyAction(s, a, createRng(1));
  expect(s, 'input state is not modified').toEqual(before);
  return result;
};
const ok = (s: GameState, ...actions: Action[]) =>
  actions.reduce((state, a) => {
    const result = act(state, a);
    if (!result.ok) throw new Error(result.reason);
    return result.state;
  }, s);

const person = { age: 30, skills: {}, hoursPerWeek: 10 };
const total = (s: GameState) => s.wallets.reduce((a, w) => a + w.balance, 0);
const walletOf = (s: GameState, id: string) =>
  s.wallets.find(
    (w) =>
      (w.owner.type === 'household' && w.owner.householdId === id) ||
      (w.owner.type === 'person' && w.owner.personId === id),
  )!;
const stream = (personId: string): Omit<IncomeStream, 'id'> => ({
  personId,
  name: 'Job',
  amount: 500_000,
  frequency: 'monthly',
  startMonth: 0,
  annualRaiseBps: 0,
  contribution: { type: 'percent', bps: 6_000 },
});

/** Ann in one household; Bo and Cam in another, Cam with their own wallet. */
function family(): GameState {
  const s = ok(emptyGame(), { type: 'addPerson', name: 'Ann', newHousehold: 'Parents', ...person });
  const kids = ok(s, { type: 'addPerson', name: 'Bo', newHousehold: 'Kids', ...person });
  const household = kids.households[1]!.id;
  return ok(kids, {
    type: 'addPerson',
    name: 'Cam',
    householdId: household,
    ownWallet: true,
    ...person,
  });
}
const ids = (s: GameState) => ({
  ann: s.people[0]!.id,
  bo: s.people[1]?.id ?? '',
  cam: s.people[2]?.id ?? '',
  parents: s.households[0]!.id,
  kids: s.households[1]?.id ?? '',
});

describe('people', () => {
  it('gives each new household a wallet, and a person one only if asked', () => {
    const s = family();
    expect(s.households.map((h) => h.name)).toEqual(['Parents', 'Kids']);
    expect(s.wallets.map((w) => w.owner.type)).toEqual([
      'common',
      'household',
      'household',
      'person',
    ]);
    const all = [...s.people, ...s.households, ...s.wallets].map((x) => x.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it('refuses a blank name, impossible numbers and an unknown household', () => {
    const add = { type: 'addPerson', name: 'Dee', newHousehold: 'H', ...person } as const;
    expect(act(emptyGame(), { ...add, name: ' ' }).ok).toBe(false);
    expect(act(emptyGame(), { ...add, hoursPerWeek: 200 }).ok).toBe(false);
    expect(act(emptyGame(), { ...add, age: Number.NaN }).ok).toBe(false);
    expect(
      act(emptyGame(), { type: 'addPerson', name: 'Dee', householdId: 'no', ...person }).ok,
    ).toBe(false);
  });

  it('edits only what is given', () => {
    const s = family();
    const { ann } = ids(s);
    const next = ok(s, {
      type: 'updatePerson',
      personId: ann,
      changes: { skills: { finance: 1 } },
    });
    expect(next.people[0]).toEqual({ ...s.people[0], skills: { finance: 1 } });
  });

  it('closes a household that everyone has moved out of', () => {
    const s = family();
    const { ann, parents, kids } = ids(s);
    const rich = ok(s, { type: 'setCash', walletId: walletOf(s, parents).id, balance: 900 });
    const next = ok(rich, { type: 'updatePerson', personId: ann, changes: { householdId: kids } });
    expect(next.households.map((h) => h.id)).toEqual([kids]);
    expect(next.wallets[0]!.balance).toBe(900);
    expect(total(next)).toBe(900);
  });

  it('turns a personal wallet off into the household wallet', () => {
    const s = family();
    const { cam, kids } = ids(s);
    const rich = ok(s, { type: 'setCash', walletId: walletOf(s, cam).id, balance: -250 });
    const next = ok(rich, { type: 'updatePerson', personId: cam, changes: { ownWallet: false } });
    expect(next.wallets).toHaveLength(3);
    expect(walletOf(next, kids).balance).toBe(-250);
  });
});

describe('leaving', () => {
  it('passes property, loans and bills on without losing a cent', () => {
    let s = family();
    const { ann, bo, cam, parents, kids } = ids(s);
    const common = s.wallets[0]!.id;
    const mine = walletOf(s, parents).id;
    s = ok(
      s,
      { type: 'setCash', walletId: mine, balance: 5_000_000 },
      { type: 'place', templateId: 'garden', x: 0, y: 0, ownerWalletId: mine },
      { type: 'setIncome', stream: stream(ann) },
      {
        type: 'setExpense',
        expense: {
          name: 'Internet',
          amount: 10_000,
          frequency: 'monthly',
          startMonth: 0,
          payer: {
            type: 'split',
            split: {
              type: 'percent',
              shares: [
                { walletId: mine, bps: 7_000 },
                { walletId: common, bps: 3_000 },
              ],
            },
          },
        },
      },
    );
    s.loans.push({
      id: 'l',
      name: 'Truck',
      type: 'equipment',
      principal: 100,
      balance: 100,
      payment: 10,
      aprBps: 0,
      termMonths: 10,
      startMonth: 0,
      borrowerWalletId: mine,
      cosignerIds: [ann, bo],
    });

    const next = ok(s, { type: 'removePerson', personId: ann });
    expect(next.people.map((p) => p.id)).toEqual([bo, cam]);
    expect(next.households.map((h) => h.id)).toEqual([kids]);
    expect(next.incomeStreams).toEqual([]);
    expect(total(next)).toBe(total(s));
    expect(next.items[0]).toMatchObject({
      ownerWalletId: common,
      paidBy: [{ walletId: common, amount: 150_000 }],
    });
    expect(next.loans[0]).toMatchObject({ borrowerWalletId: common, cosignerIds: [bo] });
    expect(next.expenses[0]!.payer).toEqual({
      type: 'split',
      split: { type: 'percent', shares: [{ walletId: common, bps: 10_000 }] },
    });
    expect(JSON.stringify({ ...next, log: [] })).not.toContain(`"${mine}"`);
    expect(() => calcMonth(next)).not.toThrow();
  });

  it('drops a departed wallet from an equal split', () => {
    let s = family();
    const { cam } = ids(s);
    const walletIds = [walletOf(s, cam).id, s.wallets[0]!.id];
    s = ok(s, {
      type: 'setExpense',
      expense: {
        name: 'Phone',
        amount: 100,
        frequency: 'monthly',
        startMonth: 0,
        payer: { type: 'split', split: { type: 'equal', walletIds } },
      },
    });
    const next = ok(s, { type: 'removePerson', personId: cam });
    expect(next.expenses[0]!.payer).toMatchObject({ split: { walletIds: [walletIds[1]] } });
  });

  it("moves a leaver's own wallet to the household they shared", () => {
    let s = family();
    const { cam, kids } = ids(s);
    s = ok(s, { type: 'setCash', walletId: walletOf(s, cam).id, balance: 4_200 });
    const next = ok(s, { type: 'removePerson', personId: cam });
    expect(walletOf(next, kids).balance).toBe(4_200);
  });
});

describe('income and expenses', () => {
  it('adds, replaces and removes a stream', () => {
    let s = family();
    const { ann } = ids(s);
    s = ok(s, { type: 'setIncome', stream: stream(ann) });
    const id = s.incomeStreams[0]!.id;
    s = ok(s, { type: 'setIncome', stream: { ...stream(ann), id, amount: 100 } });
    expect(s.incomeStreams).toMatchObject([{ id, amount: 100 }]);
    expect(ok(s, { type: 'removeIncome', streamId: id }).incomeStreams).toEqual([]);
  });

  it('refuses bad income', () => {
    const s = family();
    const { ann } = ids(s);
    const bad: Partial<IncomeStream>[] = [
      { personId: 'no' },
      { amount: 1.5 },
      { amount: -1 },
      { contribution: { type: 'percent', bps: 10_001 } },
      { endMonth: -1 },
      { id: 'missing' },
    ];
    for (const change of bad) {
      expect(act(s, { type: 'setIncome', stream: { ...stream(ann), ...change } }).ok).toBe(false);
    }
  });

  it('refuses splits that do not cover the whole bill', () => {
    const s = family();
    const [a, b] = s.wallets.map((w) => w.id);
    const payers: Payer[] = [
      {
        type: 'split',
        split: {
          type: 'percent',
          shares: [
            { walletId: a!, bps: 5_000 },
            { walletId: b!, bps: 4_000 },
          ],
        },
      },
      { type: 'split', split: { type: 'equal', walletIds: [a!, a!] } },
      { type: 'split', split: { type: 'usage', shares: [{ walletId: a!, units: 0 }] } },
      { type: 'wallet', walletId: 'no' },
    ];
    for (const payer of payers) {
      const expense = {
        name: 'X',
        amount: 1,
        frequency: 'monthly',
        startMonth: 0,
        payer,
      } as const;
      expect(act(s, { type: 'setExpense', expense }).ok).toBe(false);
    }
  });
});

describe('owners, prices and cash', () => {
  it('changes who owns an item and who pays its upkeep', () => {
    let s = family();
    const [common, mine] = s.wallets.map((w) => w.id);
    s = ok(s, { type: 'place', templateId: 'garden', x: 0, y: 0 });
    const itemId = s.items[0]!.id;
    s = ok(s, {
      type: 'setPayer',
      itemId,
      ownerWalletId: mine!,
      upkeepPayer: { type: 'wallet', walletId: common! },
    });
    expect(s.items[0]).toMatchObject({ ownerWalletId: mine });
    expect(calcMonth(s).lines.find((l) => l.category === 'upkeep')!.walletId).toBe(common);
    s = ok(s, { type: 'setPayer', itemId, upkeepPayer: null });
    expect(s.items[0]!.upkeepPayer).toBeUndefined();
    expect(calcMonth(s).lines.find((l) => l.category === 'upkeep')!.walletId).toBe(mine);
  });

  it('sets a price, and cash only in planning mode', () => {
    const s = emptyGame();
    expect(ok(s, { type: 'setMarketPrice', key: 'eggs', price: 600 }).market.eggs.price).toBe(600);
    expect(act(s, { type: 'setMarketPrice', key: 'eggs', price: 0 }).ok).toBe(false);
    const cash = { type: 'setCash', walletId: 'common', balance: 1 } as const;
    expect(act({ ...s, mode: 'challenge' }, cash).ok).toBe(false);
  });
});

describe('the plot photo', () => {
  it('is set and removed', () => {
    const photo = { assetKey: 'p1', opacity: 0.9 };
    const s = ok(emptyGame(), { type: 'setPhoto', photo });
    expect(s.plot).toEqual({ acres: 5, photo });
    expect(ok(s, { type: 'setPhoto', photo: null }).plot).toEqual({ acres: 5 });
    expect(act(s, { type: 'setPhoto', photo: { assetKey: '', opacity: 1 } }).ok).toBe(false);
  });
});
