import type { Cents, GameState, LogEntry } from '@homestead/shared';
import { calcMonth, paymentDue } from './calc';
import { monthlyInterest } from './money';
import type { Rng } from './rng';

export type SimEvent =
  | { type: 'monthClosed'; month: number; net: Cents; laborFactor: number }
  | { type: 'loanPaidOff'; loanId: string; name: string }
  | { type: 'overdrawn'; walletId: string; balance: Cents };

export type ActionResult =
  { ok: true; state: GameState; events: SimEvent[] } | { ok: false; reason: string };

const dollars = (c: Cents) => `${c < 0 ? '−' : ''}$${Math.round(Math.abs(c) / 100)}`;

/**
 * Closes the current month. Does not modify `state`.
 * Challenge events will draw from `rng` once they exist (step 5).
 */
export function advanceMonth(state: GameState, rng: Rng): ActionResult {
  if (state.pendingEvent) return { ok: false, reason: 'Resolve the pending event first.' };

  const { lines, net, laborFactor } = calcMonth(state);
  const month = state.month;
  const events: SimEvent[] = [{ type: 'monthClosed', month, net, laborFactor }];
  const log: LogEntry[] = [];

  const wallets = state.wallets.map((w) => ({
    ...w,
    balance: lines.reduce((a, l) => (l.walletId === w.id ? a + l.amount : a), w.balance),
  }));

  const nextLoans = state.loans.flatMap((loan) => {
    const balance =
      loan.balance + monthlyInterest(loan.balance, loan.aprBps) - paymentDue(loan, month);
    if (balance > 0) return [{ ...loan, balance }];
    events.push({ type: 'loanPaidOff', loanId: loan.id, name: loan.name });
    log.push({ month, text: `${loan.name} paid in full!` });
    return [];
  });

  const modifiers = state.modifiers
    .map((m) => ({ ...m, monthsLeft: m.monthsLeft - 1 }))
    .filter((m) => m.monthsLeft > 0);

  const short = laborFactor < 1 ? `, labor short (${Math.round(laborFactor * 100)}% output)` : '';
  log.push({ month, text: `Month closed: net ${dollars(net)}${short}.`, lines });

  if (state.mode === 'challenge') {
    for (const w of wallets) {
      if (w.balance < 0) events.push({ type: 'overdrawn', walletId: w.id, balance: w.balance });
    }
  }

  return {
    ok: true,
    events,
    state: {
      ...state,
      month: month + 1,
      wallets,
      loans: nextLoans,
      modifiers,
      log: [...state.log, ...log],
      history: [
        ...state.history,
        { month, balances: Object.fromEntries(wallets.map((w) => [w.id, w.balance])) },
      ],
      rngState: rng.getState(),
    },
  };
}
