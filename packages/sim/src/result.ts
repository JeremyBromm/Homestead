import type { Cents, GameState, Id } from '@homestead/shared';

export type SimEvent =
  | { type: 'monthClosed'; month: number; net: Cents; laborFactor: number }
  | { type: 'eventRaised'; eventId: Id }
  | { type: 'eventResolved'; eventId: Id; choice: number }
  | { type: 'loanTaken'; loanId: Id; amount: Cents }
  | { type: 'loanPaidOff'; loanId: Id; name: string }
  | { type: 'overdrawn'; walletId: Id; balance: Cents }
  | { type: 'itemPlaced'; itemId: Id; cost: Cents }
  | { type: 'itemRemoved'; itemId: Id; refund: Cents }
  | { type: 'buildingDesigned'; templateId: Id }
  | { type: 'personAdded'; personId: Id }
  | { type: 'personRemoved'; personId: Id }
  | { type: 'walletClosed'; walletId: Id; intoWalletId: Id; balance: Cents }
  | { type: 'incomeSet'; streamId: Id }
  | { type: 'expenseSet'; expenseId: Id };

/** A refused action gives a reason and leaves the state as it was. */
export type ActionResult =
  { ok: true; state: GameState; events: SimEvent[] } | { ok: false; reason: string };

export const refuse = (reason: string): ActionResult => ({ ok: false, reason });

/** Whole dollars, for log text. */
export const dollars = (c: Cents) =>
  `${c < 0 ? '−' : ''}$${Math.round(Math.abs(c) / 100).toLocaleString('en-US')}`;
