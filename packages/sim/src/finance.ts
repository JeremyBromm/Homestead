import type {
  Cents,
  Expense,
  GameState,
  Id,
  IncomeStream,
  MarketKey,
  Payer,
  PlacedItem,
} from '@homestead/shared';
import { refuse, type ActionResult, type SimEvent } from './result';
import { isCount, payerProblem } from './validate';

/** Adds a stream, or replaces the one with the same id. */
export interface SetIncomeAction {
  type: 'setIncome';
  stream: Omit<IncomeStream, 'id'> & { id?: Id };
}
export interface RemoveIncomeAction {
  type: 'removeIncome';
  streamId: Id;
}
/** Adds an expense, or replaces the one with the same id. */
export interface SetExpenseAction {
  type: 'setExpense';
  expense: Omit<Expense, 'id'> & { id?: Id };
}
export interface RemoveExpenseAction {
  type: 'removeExpense';
  expenseId: Id;
}
export interface SetPayerAction {
  type: 'setPayer';
  itemId: Id;
  ownerWalletId?: Id;
  /** `null` goes back to the owner paying. */
  upkeepPayer?: Payer | null;
}
export interface SetMarketPriceAction {
  type: 'setMarketPrice';
  key: MarketKey;
  price: Cents;
}
export interface SetPhotoAction {
  type: 'setPhoto';
  /** `null` removes it. The image itself is stored by the app under `assetKey`. */
  photo: NonNullable<GameState['plot']['photo']> | null;
}
export interface SetCashAction {
  type: 'setCash';
  walletId: Id;
  balance: Cents;
}

const done = (state: GameState, events: SimEvent[] = []): ActionResult => ({
  ok: true,
  state,
  events,
});

function datesProblem(x: { startMonth: number; endMonth?: number }): string | null {
  if (!isCount(x.startMonth)) return 'Bad start month.';
  if (x.endMonth !== undefined && !(isCount(x.endMonth) && x.endMonth >= x.startMonth)) {
    return 'The end must not be before the start.';
  }
  return null;
}

/** Replaces the entry with the same id, or appends. Returns null for an unknown id. */
function upsert<T extends { id: Id }>(
  state: GameState,
  list: T[],
  entry: Omit<T, 'id'> & { id?: Id },
  prefix: string,
): { list: T[]; id: Id; nextId: number } | null {
  if (entry.id !== undefined) {
    if (!list.some((x) => x.id === entry.id)) return null;
    const next = list.map((x) => (x.id === entry.id ? (entry as T) : x));
    return { list: next, id: entry.id, nextId: state.nextId };
  }
  const id = `${prefix}${state.nextId}`;
  return { list: [...list, { ...entry, id } as T], id, nextId: state.nextId + 1 };
}

export function setIncome(state: GameState, { stream }: SetIncomeAction): ActionResult {
  if (!state.people.some((p) => p.id === stream.personId)) return refuse('No such person.');
  if (!isCount(stream.amount)) return refuse('Enter an amount of zero or more.');
  const rule = stream.contribution;
  const badRule =
    rule.type === 'percent' ? !isCount(rule.bps) || rule.bps > 10_000 : !isCount(rule.amount);
  if (badRule) return refuse('The share for the common fund must be from 0 to 100%.');
  if (!isCount(stream.annualRaiseBps)) return refuse('Bad raise.');
  const dates = datesProblem(stream);
  if (dates) return refuse(dates);

  const result = upsert<IncomeStream>(state, state.incomeStreams, stream, 's');
  if (!result) return refuse('No such income.');
  return done({ ...state, incomeStreams: result.list, nextId: result.nextId }, [
    { type: 'incomeSet', streamId: result.id },
  ]);
}

export function removeIncome(state: GameState, { streamId }: RemoveIncomeAction): ActionResult {
  const incomeStreams = state.incomeStreams.filter((s) => s.id !== streamId);
  if (incomeStreams.length === state.incomeStreams.length) return refuse('No such income.');
  return done({ ...state, incomeStreams });
}

export function setExpense(state: GameState, { expense }: SetExpenseAction): ActionResult {
  if (!expense.name.trim()) return refuse('Name the expense.');
  if (!isCount(expense.amount)) return refuse('Enter an amount of zero or more.');
  const problem = datesProblem(expense) ?? payerProblem(state, expense.payer);
  if (problem) return refuse(problem);

  const result = upsert<Expense>(state, state.expenses, expense, 'e');
  if (!result) return refuse('No such expense.');
  return done({ ...state, expenses: result.list, nextId: result.nextId }, [
    { type: 'expenseSet', expenseId: result.id },
  ]);
}

export function removeExpense(state: GameState, { expenseId }: RemoveExpenseAction): ActionResult {
  const expenses = state.expenses.filter((e) => e.id !== expenseId);
  if (expenses.length === state.expenses.length) return refuse('No such expense.');
  return done({ ...state, expenses });
}

export function setPayer(state: GameState, action: SetPayerAction): ActionResult {
  const item = state.items.find((i) => i.id === action.itemId);
  if (!item) return refuse('No such item.');
  const { ownerWalletId, upkeepPayer } = action;
  const problem =
    (ownerWalletId !== undefined
      ? payerProblem(state, { type: 'wallet', walletId: ownerWalletId })
      : null) ?? (upkeepPayer ? payerProblem(state, upkeepPayer) : null);
  if (problem) return refuse(problem);

  const next: PlacedItem = { ...item, ...(ownerWalletId !== undefined && { ownerWalletId }) };
  if (upkeepPayer) next.upkeepPayer = upkeepPayer;
  if (upkeepPayer === null) delete next.upkeepPayer;
  return done({ ...state, items: state.items.map((i) => (i === item ? next : i)) });
}

export function setMarketPrice(
  state: GameState,
  { key, price }: SetMarketPriceAction,
): ActionResult {
  if (!Object.hasOwn(state.market, key)) return refuse('Unknown market item.');
  if (!isCount(price) || price === 0) return refuse('Enter a price above zero.');
  return done({ ...state, market: { ...state.market, [key]: { ...state.market[key], price } } });
}

export function setCash(state: GameState, { walletId, balance }: SetCashAction): ActionResult {
  if (state.mode !== 'plan') return refuse('Cash can only be edited in planning mode.');
  if (!state.wallets.some((w) => w.id === walletId)) return refuse('Unknown wallet.');
  if (!Number.isSafeInteger(balance)) return refuse('Enter a whole number of cents.');
  return done({
    ...state,
    wallets: state.wallets.map((w) => (w.id === walletId ? { ...w, balance } : w)),
  });
}

export function setPhoto(state: GameState, { photo }: SetPhotoAction): ActionResult {
  if (photo && !(photo.assetKey && photo.opacity >= 0 && photo.opacity <= 1)) {
    return refuse('That photo can’t be used.');
  }
  const { acres } = state.plot;
  return done({ ...state, plot: photo ? { acres, photo: { ...photo } } : { acres } });
}
