import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  applyAction,
  buildCost,
  createRng,
  findTemplate,
  itemBounds,
  plotSide,
  type Action,
  type GameState,
  type Payer,
} from '../src';
import { clone, emptyGame, fromPrototype } from './helpers';
import { loadPrototype } from './prototypeOracle';

const act = (s: GameState, a: Action) => {
  const before = clone(s);
  const result = applyAction(s, a, createRng(1));
  expect(s, 'input state is not modified').toEqual(before);
  return result;
};
const ok = (s: GameState, a: Action) => {
  const result = act(s, a);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};
const balances = (s: GameState) => s.wallets.map((w) => w.balance);
const place = (templateId: string, x = 100, y = 100): Action => ({
  type: 'place',
  templateId,
  x,
  y,
});

/** Common fund and two households. */
function game(cash = 10_000_000, over: Partial<GameState> = {}): GameState {
  return emptyGame({
    households: [
      { id: 'h1', name: 'A' },
      { id: 'h2', name: 'B' },
    ],
    wallets: [
      { id: 'common', owner: { type: 'common' }, balance: cash },
      { id: 'w1', owner: { type: 'household', householdId: 'h1' }, balance: cash },
      { id: 'w2', owner: { type: 'household', householdId: 'h2' }, balance: 0 },
    ],
    ...over,
  });
}
const half: Payer = {
  type: 'split',
  split: { type: 'equal', walletIds: ['common', 'w1'] },
};

describe('costs', () => {
  it('match the prototype for every building, with and without carpentry', () => {
    const proto = loadPrototype();
    for (const carpenter of [false, true]) {
      const p = proto.sample();
      p.family = [{ name: 'A', age: 40, hrs: 10, skills: carpenter ? ['carpentry'] : [] }];
      proto.set(p);
      const s = fromPrototype(p);
      for (const t of CATALOG) expect(buildCost(s, t), t.id).toBe(proto.cost(t.id) * 100);
    }
  });
});

describe('place', () => {
  it('adds the item, charges the owner and logs it', () => {
    const s = ok(game(), { ...(place('well') as object), ownerWalletId: 'w1' } as Action);
    expect(balances(s)).toEqual([10_000_000, 8_500_000, 0]);
    expect(s.items).toMatchObject([{ id: 'i1', templateId: 'well', ownerWalletId: 'w1' }]);
    expect(s.nextId).toBe(2);
    expect(s.log.at(-1)).toMatchObject({ text: 'Well + pump placed for $15,000.' });
  });

  it('can split the price', () => {
    const s = ok(game(), { type: 'place', templateId: 'well', x: 0, y: 0, payer: half });
    expect(balances(s)).toEqual([9_250_000, 9_250_000, 0]);
  });

  it('is refused in challenge mode if any payer is short', () => {
    const s = game(1_000_000, { mode: 'challenge' });
    expect(act(s, place('well'))).toEqual({
      ok: false,
      reason: 'Need $15,000. Take a loan first.',
    });
    const split: Payer = {
      type: 'split',
      split: { type: 'equal', walletIds: ['common', 'w2'] },
    };
    expect(act(s, { type: 'place', templateId: 'well', x: 0, y: 0, payer: split }).ok).toBe(false);
    expect(act(s, place('garden')).ok).toBe(true);
  });

  it('goes negative in planning mode to show the funding gap', () => {
    expect(balances(ok(game(0), place('well')))[0]).toBe(-1_500_000);
  });

  it('refuses unknown buildings, wallets and empty splits', () => {
    expect(act(game(), place('castle')).ok).toBe(false);
    expect(
      act(game(), { type: 'place', templateId: 'well', x: 0, y: 0, ownerWalletId: 'no' }).ok,
    ).toBe(false);
    const none: Payer = { type: 'split', split: { type: 'percent', shares: [] } };
    expect(act(game(), { type: 'place', templateId: 'well', x: 0, y: 0, payer: none }).ok).toBe(
      false,
    );
  });
});

describe('move and rotate', () => {
  const side = plotSide(5);
  const inside = (s: GameState) => {
    for (const item of s.items) {
      const b = itemBounds(item, findTemplate(s, item.templateId).footprint);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(side);
      expect(b.y + b.h).toBeLessThanOrEqual(side);
    }
  };

  it('keeps a building on the plot in every rotation and corner', () => {
    // 70×60 and 50×40 differ by an even number; the coop (24×16) and bees (16×10) too.
    for (const id of ['house', 'orchard', 'barn', 'bees']) {
      let s = ok(game(), place(id));
      for (let turn = 0; turn < 4; turn++) {
        for (const [x, y] of [
          [-999, -999],
          [999, -999],
          [-999, 999],
          [999, 999],
        ] as const) {
          s = ok(s, { type: 'move', itemId: 'i1', x, y });
          inside(s);
        }
        s = ok(s, { type: 'rotate', itemId: 'i1' });
        inside(s);
      }
      expect(s.items[0]!.rotation).toBe(0);
    }
  });

  it('rounds to whole feet and costs nothing', () => {
    const placed = ok(game(), place('well'));
    const moved = ok(placed, { type: 'move', itemId: 'i1', x: 12.6, y: 30.2 });
    expect(moved.items[0]).toMatchObject({ x: 13, y: 30 });
    expect(balances(moved)).toEqual(balances(placed));
  });

  it('refuses a missing item', () => {
    expect(act(game(), { type: 'rotate', itemId: 'i9' }).ok).toBe(false);
  });
});

describe('remove', () => {
  const remove: Action = { type: 'remove', itemId: 'i1' };

  it('undoes the purchase in the build month, returning each payer their share', () => {
    const s = game(10_000_000, { mode: 'challenge' });
    const placed = ok(s, {
      type: 'place',
      templateId: 'well',
      x: 0,
      y: 0,
      ownerWalletId: 'w1',
      payer: half,
    });
    const removed = ok(placed, remove);
    expect(balances(removed)).toEqual(balances(s));
    expect(removed.items).toEqual([]);
  });

  it('pays the owner 40% salvage later in challenge mode', () => {
    const placed = ok(game(10_000_000, { mode: 'challenge' }), {
      type: 'place',
      templateId: 'well',
      x: 0,
      y: 0,
      ownerWalletId: 'w1',
      payer: half,
    });
    const removed = ok({ ...placed, month: 1 }, remove);
    expect(balances(removed)).toEqual([9_250_000, 9_250_000 + 600_000, 0]);
    expect(removed.log.at(-1)!.text).toBe('Well + pump removed, $6,000 back (salvage).');
  });

  it('refunds what was paid, even if the price has changed since', () => {
    const placed = ok(game(100_000_000), place('house'));
    placed.market.build.price *= 2;
    expect(balances(ok(placed, remove))[0]).toBe(100_000_000);
  });

  it("gives today's cost back for an item with no payment record", () => {
    const s = game(0, {
      items: [
        {
          id: 'i1',
          templateId: 'well',
          x: 0,
          y: 0,
          rotation: 0,
          builtMonth: 0,
          ownerWalletId: 'w2',
        },
      ],
    });
    expect(balances(ok(s, remove))).toEqual([0, 0, 1_500_000]);
  });
});

describe('designBuilding', () => {
  const design: Action = {
    type: 'designBuilding',
    name: '  Our dream home ',
    kind: 'house',
    stories: 2,
    width: 44,
    depth: 32,
    finishBps: 10_000,
    roofColor: '#9a4a35',
  };

  it('adds a template without spending anything, and it can be placed', () => {
    const designed = ok(game(100_000_000), design);
    expect(balances(designed)[0]).toBe(100_000_000);
    expect(designed.customTemplates).toMatchObject([
      {
        id: 'c1',
        name: 'Our dream home',
        footprint: { w: 44, h: 32 },
        upkeep: 33_800,
        desc: '2,816 sq ft, 2 story',
      },
    ]);
    // 2,816 sq ft × $165
    expect(balances(ok(designed, place('c1')))[0]).toBe(100_000_000 - 46_464_000);
  });

  it('keeps dimensions within limits', () => {
    const s = ok(game(), { ...design, width: 1, depth: 5_000 });
    expect(s.customTemplates[0]!.footprint).toEqual({ w: 8, h: 200 });
  });
});

describe('designer options', () => {
  const house: Action = {
    type: 'designBuilding',
    name: 'Cottage',
    kind: 'house',
    stories: 1,
    width: 40,
    depth: 30,
    finishBps: 10_000,
    roofColor: '#9a4a35',
  };
  /** What the design costs to build with these choices, in cents. */
  const costs = (change: object) => {
    const designed = ok(game(100_000_000), { ...house, ...change } as Action);
    return buildCost(designed, designed.customTemplates[0]!);
  };
  // 1,200 sq ft × $165
  const plain = 19_800_000;

  it('prices the roof style', () => {
    expect(costs({})).toBe(plain);
    expect(costs({ roofStyle: 'gable' })).toBe(plain);
    expect(costs({ roofStyle: 'hip' })).toBe(20_988_000);
    expect(costs({ roofStyle: 'flat' })).toBe(18_612_000);
  });

  it('prices a porch on a home, at the finish level', () => {
    // 28 ft × 5.4 ft = 151 sq ft × $30
    expect(costs({ porch: true })).toBe(plain + 453_000);
    // $273,415.50, and prices are to the nearest dollar.
    expect(costs({ porch: true, finishBps: 13_500 })).toBe(27_341_600);
  });

  it('gives a barn no porch', () => {
    expect(costs({ kind: 'barn', porch: true })).toBe(costs({ kind: 'barn' }));
  });

  it('charges nothing for the siding colour, and keeps the choices', () => {
    expect(costs({ siding: '#8fa585' })).toBe(plain);
    const designed = ok(game(), { ...house, siding: '#8fa585', roofStyle: 'hip' } as Action);
    expect(designed.customTemplates[0]!.design).toEqual({
      stories: 1,
      roofColor: '#9a4a35',
      roofStyle: 'hip',
      siding: '#8fa585',
      porch: false,
    });
  });

  it('refuses a roof it does not know', () => {
    const s = game();
    const result = applyAction(s, { ...house, roofStyle: 'dome' } as never, createRng(s.rngState));
    expect(result.ok).toBe(false);
  });
});
