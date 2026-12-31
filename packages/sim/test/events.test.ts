import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  DIFFICULTY,
  EVENTS,
  applyAction,
  calcMonth,
  createRng,
  describeEvent,
  rollEvent,
  type Action,
  type GameState,
} from '../src';
import { clone, emptyGame, fromPrototype } from './helpers';
import { loadPrototype, loadPrototypeEvents, type ProtoState } from './prototypeOracle';

const act = (s: GameState, a: Action) => {
  const before = clone(s);
  const result = applyAction(s, a, createRng(s.rngState));
  expect(s, 'input state is not modified').toEqual(before);
  return result;
};
const ok = (s: GameState, a: Action) => {
  const result = act(s, a);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};

const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;

/** The sample homestead with every building, so every event can happen. */
function everything(skills: string[]): ProtoState & { diff: string } {
  const p = loadPrototype().sample() as ProtoState & { diff: string };
  p.items = CATALOG.map((t, i) => ({ uid: i + 1, tid: t.id, x: 0, y: 0, rot: 0, built: 0 }));
  p.family = [{ name: 'Ada', age: 40, hrs: 30, skills }];
  return p;
}

describe('event choices', () => {
  const skillSets = [[], ['mechanic', 'carpentry']];

  it.each(skillSets)('show and do what the prototype does (skills: %s)', (...skills) => {
    for (const difficulty of DIFFICULTIES) {
      const { severity } = DIFFICULTY[difficulty];
      EVENTS.forEach((def, index) => {
        for (let choice = 0; choice < def.choices.length; choice++) {
          const p = everything(skills);
          p.cash = 1_000_000;
          const proto = loadPrototypeEvents(() => 0);
          proto.set(p);
          const theirs = proto.list(severity)[index]!;

          const start = fromPrototype(p);
          start.pendingEvent = {
            eventId: def.id,
            severity,
            ...(def.person && { personId: 'p0' }),
          };
          const shown = describeEvent(start)!;
          const at = `${difficulty} ${def.id} #${choice}`;
          expect(shown.title, at).toBe(theirs.title);
          expect(shown.text, at).toBe(theirs.text);
          expect(shown.choices.length, at).toBe(theirs.labels.length);
          expect(shown.choices[choice]!.label, at).toBe(theirs.labels[choice]);
          // The insurance note differs on purpose: the premium is a bill, not less income.
          if (!(def.id === 'wind' && choice === 1)) {
            expect(shown.choices[choice]!.note ?? '', at).toBe(theirs.notes[choice]);
          }

          const outsideBefore = p.outside;
          const acresBefore = p.acres;
          theirs.choose(choice);
          const after = ok(start, { type: 'resolveEvent', choice });

          expect(after.pendingEvent, at).toBeNull();
          expect(after.wallets[0]!.balance, at).toBe(Math.round(p.cash * 100));
          expect(after.plot.acres, at).toBe(p.acres);
          const bill = after.expenses.reduce((a, e) => a + e.amount, 0);
          expect(bill, at).toBe((outsideBefore - p.outside) * 100);
          expect(after.plot.acres - acresBefore, at).toBe(def.id === 'neighbor' && !choice ? 2 : 0);
          expect(
            after.modifiers.map((m) => [
              m.label,
              m.monthsLeft,
              m.effect.mult,
              m.effect.type === 'output' ? m.effect.target : 'person',
            ]),
            at,
          ).toEqual(p.mods.map((m) => [m.label, m.months, m.mult, m.kind ?? 'person']));
          // And the next month still adds up to the same money.
          const ours = calcMonth(after).net;
          const oracle = loadPrototype();
          oracle.set(p);
          expect(Math.abs(ours - oracle.calc(p.month).net * 100), at).toBeLessThanOrEqual(10);
        }
      });
    }
  });

  it('only refuses a purchase that cannot be paid for', () => {
    const broke = emptyGame({ pendingEvent: { eventId: 'neighbor', severity: 1 } });
    expect(act(broke, { type: 'resolveEvent', choice: 0 })).toEqual({
      ok: false,
      reason: 'Need $22,000. Take a loan first.',
    });
    expect(ok(broke, { type: 'resolveEvent', choice: 1 }).plot.acres).toBe(5);

    const truck = emptyGame({ pendingEvent: { eventId: 'truck', severity: 1 } });
    expect(ok(truck, { type: 'resolveEvent', choice: 0 }).wallets[0]!.balance).toBe(-200_000);
  });

  it('refuses a missing event, choice or wallet', () => {
    const s = emptyGame({ pendingEvent: { eventId: 'truck', severity: 1 } });
    expect(act(emptyGame(), { type: 'resolveEvent', choice: 0 }).ok).toBe(false);
    expect(act(s, { type: 'resolveEvent', choice: 5 }).ok).toBe(false);
    expect(act(s, { type: 'resolveEvent', choice: 0, walletId: 'no' }).ok).toBe(false);
  });
});

describe('event rolls', () => {
  it('pick the same events as the prototype from the same random numbers', () => {
    const kinds = [[], ['coop'], ['well', 'garden'], CATALOG.map((t) => t.id)];
    let raised = 0;
    // Building the prototype's functions is slow, so do it once and swap the generator.
    let rng = createRng(0);
    const proto = loadPrototypeEvents(() => rng.next());
    for (const difficulty of DIFFICULTIES) {
      for (const tids of kinds) {
        for (let seed = 1; seed <= 150; seed++) {
          const p = everything([]);
          p.diff = difficulty;
          p.items = tids.map((tid, i) => ({ uid: i + 1, tid, x: 0, y: 0, rot: 0, built: 0 }));
          p.family = ['Ada', 'Ben', 'Cam'].map((name) => ({ name, age: 30, hrs: 10, skills: [] }));
          rng = createRng(seed);
          proto.set(p);
          const theirs = proto.roll();

          const state = { ...fromPrototype(p), difficulty };
          const pending = rollEvent(state, createRng(seed));
          const ours = describeEvent({ ...state, pendingEvent: pending });
          expect(ours?.title ?? null).toBe(theirs?.title ?? null);
          expect(ours?.text ?? null).toBe(theirs?.text ?? null);
          if (ours) raised++;
        }
      }
    }
    expect(raised).toBeGreaterThan(500);
  });

  it('only happen in challenge mode, and block the month until answered', () => {
    const play = (mode: GameState['mode']) => {
      let s = emptyGame({ mode });
      for (let m = 0; m < 60 && !s.pendingEvent; m++) s = ok(s, { type: 'advanceMonth' });
      return s;
    };
    expect(play('plan').pendingEvent).toBeNull();
    const waiting = play('challenge');
    expect(waiting.pendingEvent).not.toBeNull();
    expect(act(waiting, { type: 'advanceMonth' }).ok).toBe(false);
  });

  it('replay the same game from the same seed, even after a reload', () => {
    const run = (seed: number, reload: boolean) => {
      let s = fromPrototype(everything(['mechanic']));
      s.mode = 'challenge';
      s.rngState = seed;
      for (let m = 0; m < 36; m++) {
        s = ok(s, { type: 'advanceMonth' });
        if (reload) s = clone(s);
        if (s.pendingEvent) {
          const choice = describeEvent(s)!.choices.length - 1;
          s = ok(s, { type: 'resolveEvent', choice });
        }
      }
      return s;
    };
    expect(run(99, true)).toEqual(run(99, false));
    expect(run(100, false).log).not.toEqual(run(99, false).log);
  });
});
