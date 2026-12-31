import { describe, expect, it } from 'vitest';
import { CATALOG, advanceMonth, calcMonth, createRng, type LedgerLine } from '../src';
import { fromPrototype } from './helpers';
import { loadPrototype, type ProtoState } from './prototypeOracle';

const proto = loadPrototype();

function byLabel(lines: LedgerLine[]) {
  const out: Record<string, number> = {};
  for (const l of lines) {
    const label = l.category === 'income' ? 'Outside income' : l.label;
    out[label] = (out[label] ?? 0) + l.amount;
  }
  return out;
}

function expectParity(p: ProtoState, months: number) {
  proto.set(p);
  let state = fromPrototype(p);
  const rng = createRng(state.rngState);
  for (let m = 0; m < months; m++) {
    const theirs = proto.calc(p.month);
    const ours = calcMonth(state);
    const lines = byLabel(ours.lines);
    const expected = theirs.L.filter(([, a]) => Math.round(a * 100) !== 0);
    expect(Object.keys(lines).sort(), `labels, month ${m}`).toEqual(
      expected.map(([l]) => l).sort(),
    );
    for (const [label, dollars] of expected) {
      // A loan's last payment also absorbs the cents lost to rounding the earlier ones.
      const allowed = label.endsWith(' payment') ? 25 : 1;
      expect(Math.abs(lines[label]! - dollars * 100), `${label}, month ${m}`).toBeLessThanOrEqual(
        allowed,
      );
    }
    expect(ours.laborFactor).toBeCloseTo(theirs.lf, 10);

    proto.close();
    const result = advanceMonth(state, rng);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;

    // Rounding each line to a cent may drift a little; never by a whole dollar.
    expect(Math.abs(state.wallets[0]!.balance - p.cash * 100), `cash, month ${m}`).toBeLessThan(
      100,
    );
    expect(state.loans.map((l) => l.name)).toEqual(p.loans.map((l) => l.name));
    state.loans.forEach((l, i) => {
      expect(Math.abs(l.balance - p.loans[i]!.bal * 100)).toBeLessThan(500);
    });
    expect(state.modifiers.map((x) => x.monthsLeft)).toEqual(p.mods.map((x) => x.months));
  }
}

describe('parity with the prototype', () => {
  it('matches the sample homestead over four years', () => {
    expectParity(proto.sample(), 48);
  });

  it('matches every building, a custom design, a child, modifiers and a short loan', () => {
    const p = proto.sample();
    p.items = [];
    CATALOG.forEach((t, i) =>
      p.items.push({ uid: i + 1, tid: t.id, x: 0, y: 0, rot: 0, built: 0 }),
    );
    p.custom = [
      {
        id: 'c1',
        name: 'Dream home',
        kind: 'house',
        w: 44,
        h: 32,
        sqft: 2816,
        rate: 'build',
        finish: 1.35,
        upkeep: 338,
        desc: '',
      },
    ];
    p.items.push({ uid: 99, tid: 'c1', x: 0, y: 0, rot: 0, built: 0 });
    // Short-handed, with a child whose hours are capped.
    p.family = [
      { name: 'Ada', age: 40, hrs: 8, skills: ['cooking'] },
      { name: 'Ben', age: 9, hrs: 20, skills: ['animals'] },
    ];
    p.mods = [
      { kind: 'food', mult: 0.6, months: 1, label: 'Hauling water' },
      { kind: 'coop', mult: 1.3, months: 3, label: 'Bakery order' },
      { kind: 'garden', mult: 0.5, months: 9, label: 'Drought' },
      { member: 'Ada', mult: 0.5, months: 2, label: 'Ada injured' },
    ];
    const r = 12 / 1200;
    p.loans.push({
      name: 'Personal',
      amt: 25000,
      apr: 12,
      yrs: 3,
      bal: 25000,
      pay: (25000 * r) / (1 - (1 + r) ** -36),
    });
    expectParity(p, 40);
  });

  it('matches a bare plot with no family', () => {
    const p = proto.sample();
    // Income belongs to a person here, so no family means no outside income.
    Object.assign(p, { items: [], loans: [], family: [], outside: 0 });
    expectParity(p, 12);
  });

  it('gives the known first month of the sample', () => {
    const calc = calcMonth(fromPrototype(proto.sample()));
    expect(byLabel(calc.lines)).toEqual({
      'Outside income': 750_000,
      'Sales: Coop, 15 hens': 10_247,
      'Feed and hay': -4_000,
      'Upkeep and utilities': -31_500,
      'Mortgage payment': -158_017,
    });
    expect(calc.net).toBe(566_730);
  });
});
