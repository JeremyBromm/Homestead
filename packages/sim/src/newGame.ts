import {
  LOAN_PRODUCTS,
  SAMPLE,
  STARTING_MARKET,
  type Cents,
  type GameState,
  type IncomeStream,
  type Skill,
} from '@homestead/shared';
import { placeItem } from './build';
import { addPerson } from './family';
import { setIncome } from './finance';
import { monthlyPayment } from './money';
import type { ActionResult } from './result';

export interface NewGameOptions {
  name: string;
  acres: number;
  /** Starting money in the common fund. */
  cash: Cents;
  mode: GameState['mode'];
  difficulty: GameState['difficulty'];
  moneyMode: GameState['moneyMode'];
  /** The caller supplies the calendar year and seed: the sim has no clock or randomness. */
  startYear: number;
  seed: number;
  photo?: GameState['plot']['photo'];
  /** A game whose family, incomes, designs and prices carry over. */
  from?: GameState;
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Streams still running, restarted at month 0 with the raises earned so far. */
function carryIncome(from: GameState): IncomeStream[] {
  return from.incomeStreams
    .filter((s) => s.endMonth === undefined || s.endMonth >= from.month)
    .map(({ endMonth, startMonth, ...stream }) => {
      const years = Math.max(0, Math.floor((from.month - startMonth) / 12));
      return {
        ...stream,
        amount: Math.round(stream.amount * (1 + stream.annualRaiseBps / 10_000) ** years),
        startMonth: Math.max(0, startMonth - from.month),
        ...(endMonth !== undefined && { endMonth: endMonth - from.month }),
      };
    });
}

export function createGame(options: NewGameOptions): GameState {
  const from = options.from && copy(options.from);
  const wallets = from?.wallets.filter((w) => w.owner.type !== 'common') ?? [];
  return {
    version: 1,
    name: options.name.trim() || 'Homestead',
    mode: options.mode,
    difficulty: options.difficulty,
    moneyMode: options.moneyMode,
    month: 0,
    startYear: options.startYear,
    plot: {
      acres: Math.max(0.5, options.acres || 5),
      ...(options.photo && { photo: { ...options.photo } }),
    },
    items: [],
    customTemplates: from?.customTemplates ?? [],
    people: from?.people ?? [],
    households: from?.households ?? [],
    wallets: [
      { id: 'common', owner: { type: 'common' }, balance: options.cash },
      ...wallets.map((w) => ({ ...w, balance: 0 })),
    ],
    incomeStreams: from ? carryIncome(from) : [],
    expenses: [],
    loans: [],
    market: from?.market ?? copy(STARTING_MARKET),
    modifiers: [],
    pendingEvent: null,
    log: [{ month: 0, text: 'New homestead started.' }],
    history: [],
    nextId: from?.nextId ?? 1,
    rngState: options.seed >>> 0,
  };
}

/** Builds the sample through the same actions a player would use. */
export function createSampleGame(seed: number): GameState {
  const must = (result: ActionResult) => {
    if (!result.ok) throw new Error(`Sample homestead: ${result.reason}`);
    return result.state;
  };
  let state = createGame({
    name: SAMPLE.name,
    acres: SAMPLE.acres,
    // The loan's cash arrives with the loan below.
    cash: SAMPLE.cash + SAMPLE.mortgage.principal,
    mode: 'plan',
    difficulty: 'normal',
    moneyMode: 'mixed',
    startYear: SAMPLE.startYear,
    seed,
  });

  for (const p of SAMPLE.people) {
    const household = state.households[p.household];
    state = must(
      addPerson(state, {
        type: 'addPerson',
        name: p.name,
        age: p.age,
        hoursPerWeek: p.hoursPerWeek,
        skills: Object.fromEntries(p.skills.map((s) => [s as Skill, 1])),
        ...(household
          ? { householdId: household.id }
          : { newHousehold: SAMPLE.households[p.household]! }),
      }),
    );
    state = must(
      setIncome(state, {
        type: 'setIncome',
        stream: {
          personId: state.people.at(-1)!.id,
          name: `${p.name}'s pay`,
          amount: p.income,
          frequency: 'monthly',
          startMonth: 0,
          annualRaiseBps: 0,
          contribution: { type: 'percent', bps: SAMPLE.contributionBps },
        },
      }),
    );
  }
  for (const item of SAMPLE.items) {
    state = must(placeItem(state, { type: 'place', ...item }));
  }

  // Set directly: the sample keeps the list rate, without the finance discount.
  const { name, aprBps, termMonths } = LOAN_PRODUCTS.mortgage;
  const { principal } = SAMPLE.mortgage;
  return {
    ...state,
    mode: 'challenge',
    loans: [
      {
        id: `l${state.nextId}`,
        name,
        type: 'mortgage',
        principal,
        balance: principal,
        payment: monthlyPayment(principal, aprBps, termMonths),
        aprBps,
        termMonths,
        startMonth: 0,
        borrowerWalletId: 'common',
        cosignerIds: [],
      },
    ],
    nextId: state.nextId + 1,
    log: [{ month: 0, text: SAMPLE.intro }],
  };
}
