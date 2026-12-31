import {
  DIFFICULTY,
  EVENTS,
  type Cents,
  type EventChoice,
  type GameState,
  type Id,
  type LedgerLine,
  type Modifier,
  type PendingEvent,
} from '@homestead/shared';
import { commonWalletId, findTemplate, hasSkill } from './calc';
import { dollars, refuse, type ActionResult } from './result';
import type { Rng } from './rng';

export interface ResolveEventAction {
  type: 'resolveEvent';
  /** Index into the pending event's choices. */
  choice: number;
  /** Who pays, or gets the money. Defaults to the common fund. */
  walletId?: Id;
}

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng.next() * list.length)]!;

/** The event, if any, that arrives in challenge mode this month. */
export function rollEvent(state: GameState, rng: Rng): PendingEvent | null {
  const difficulty = DIFFICULTY[state.difficulty];
  const kinds = new Set(state.items.map((i) => findTemplate(state, i.templateId).kind));
  const possible = EVENTS.filter(
    (e) => (!e.needs || e.needs.some((k) => kinds.has(k))) && (!e.person || state.people.length),
  );
  if (!(rng.next() < difficulty.eventChance) || !possible.length) return null;

  const good = possible.filter((e) => !e.bad);
  const bad = possible.filter((e) => e.bad);
  const wantGood = rng.next() < difficulty.goodChance;
  const event = pick((wantGood && good.length) || !bad.length ? good : bad, rng);
  return {
    eventId: event.id,
    severity: difficulty.severity,
    ...(event.person && { personId: pick(state.people, rng).id }),
  };
}

function price(state: GameState, choice: EventChoice, severity: number) {
  const cheaper =
    choice.withSkill && hasSkill(state, choice.withSkill.skill) ? choice.withSkill : undefined;
  const base = cheaper?.cost ?? choice.cost ?? 0;
  return {
    cost: Math.round(base * (choice.scales ? severity : 1)),
    // The skill note only shows when the skill is there to use.
    note: cheaper ? cheaper.note : choice.note,
  };
}

/** The pending event with its prices and names filled in, ready to show. */
export function describeEvent(state: GameState, walletId?: Id) {
  const pending = state.pendingEvent;
  const def = pending && EVENTS.find((e) => e.id === pending.eventId);
  if (!pending || !def) return null;

  const name = state.people.find((p) => p.id === pending.personId)?.name ?? 'Someone';
  const wallet = state.wallets.find((w) => w.id === (walletId ?? commonWalletId(state)));
  const fill = (text: string, cost: Cents) =>
    text.replaceAll('{name}', () => name).replaceAll('{cost}', () => dollars(cost));

  const choices = def.choices.map((choice) => {
    const { cost, note } = price(state, choice, pending.severity);
    return {
      label: fill(choice.label, cost),
      ...(note && { note: fill(note, cost) }),
      cost,
      gain: choice.gain ?? 0,
      affordable: !choice.mustAfford || (wallet?.balance ?? 0) >= cost,
      effects: (choice.effects ?? []).map((e) =>
        'label' in e ? { ...e, label: fill(e.label, cost) } : e,
      ),
    };
  });
  return {
    id: def.id,
    title: def.title,
    bad: def.bad,
    text: fill(def.text, choices[0]!.cost),
    personId: pending.personId,
    choices,
  };
}

export function resolveEvent(state: GameState, action: ResolveEventAction): ActionResult {
  const walletId = action.walletId ?? commonWalletId(state);
  if (!state.wallets.some((w) => w.id === walletId)) return refuse('Unknown wallet.');
  const event = describeEvent(state, walletId);
  if (!event) return refuse('There is no event to resolve.');
  const choice = event.choices[action.choice];
  if (!choice) return refuse('No such choice.');
  // Repairs can overdraw a wallet, so an event never leaves the game stuck.
  if (!choice.affordable) {
    return refuse(`Need ${dollars(choice.cost)}. Take a loan first.`);
  }

  let nextId = state.nextId;
  let { plot } = state;
  const modifiers: Modifier[] = [...state.modifiers];
  const expenses = [...state.expenses];
  for (const effect of choice.effects) {
    switch (effect.type) {
      case 'acres':
        plot = { ...plot, acres: plot.acres + effect.acres };
        break;
      case 'expense':
        expenses.push({
          id: `e${nextId++}`,
          name: effect.name,
          amount: effect.amount,
          frequency: 'monthly',
          startMonth: state.month,
          payer: { type: 'wallet', walletId },
        });
        break;
      case 'output':
        modifiers.push({
          id: `m${nextId++}`,
          label: effect.label,
          monthsLeft: effect.months,
          effect: { type: 'output', target: effect.target, mult: effect.mult },
        });
        break;
      case 'hours':
        // They may have left since the event arrived.
        if (!state.people.some((p) => p.id === event.personId)) break;
        modifiers.push({
          id: `m${nextId++}`,
          label: effect.label,
          monthsLeft: effect.months,
          effect: { type: 'hours', personId: event.personId!, mult: effect.mult },
        });
    }
  }

  const change = choice.gain - choice.cost;
  const lines: LedgerLine[] = change
    ? [{ walletId, amount: change, label: event.title, category: 'event', sourceId: event.id }]
    : [];

  return {
    ok: true,
    events: [{ type: 'eventResolved', eventId: event.id, choice: action.choice }],
    state: {
      ...state,
      nextId,
      plot,
      modifiers,
      expenses,
      pendingEvent: null,
      wallets: state.wallets.map((w) =>
        w.id === walletId ? { ...w, balance: w.balance + change } : w,
      ),
      log: [...state.log, { month: state.month, text: `${event.title}: ${choice.label}`, lines }],
    },
  };
}
