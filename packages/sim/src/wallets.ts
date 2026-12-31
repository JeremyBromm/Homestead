import type { GameState, Id, Payer } from '@homestead/shared';
import { dollars, type SimEvent } from './result';

function repointPayer(payer: Payer, from: Id, to: Id): Payer {
  if (payer.type === 'wallet') {
    return payer.walletId === from ? { type: 'wallet', walletId: to } : payer;
  }
  const { split } = payer;
  if (split.type === 'equal' || split.type === 'incomeShare') {
    // Those who are left share it. If nobody is, `to` takes over.
    const left = split.walletIds.filter((id) => id !== from);
    return { type: 'split', split: { ...split, walletIds: left.length ? left : [to] } };
  }
  // For fixed shares, `to` takes on the departed wallet's share.
  const merge = <T extends { walletId: Id }>(shares: T[], add: (a: T, b: T) => T): T[] => {
    const out = new Map<Id, T>();
    for (const share of shares) {
      const walletId = share.walletId === from ? to : share.walletId;
      const seen = out.get(walletId);
      out.set(walletId, seen ? add(seen, share) : { ...share, walletId });
    }
    return [...out.values()];
  };
  return {
    type: 'split',
    split:
      split.type === 'percent'
        ? { ...split, shares: merge(split.shares, (a, b) => ({ ...a, bps: a.bps + b.bps })) }
        : { ...split, shares: merge(split.shares, (a, b) => ({ ...a, units: a.units + b.units })) },
  };
}

/**
 * Removes a wallet. Its balance (or debt), property, loans and bills all pass to `to`,
 * so no money appears or disappears and nothing points at a missing wallet.
 */
export function closeWallet(state: GameState, from: Id, to: Id, events: SimEvent[]): GameState {
  const closing = state.wallets.find((w) => w.id === from);
  if (!closing || from === to) return state;
  const { balance } = closing;
  events.push({ type: 'walletClosed', walletId: from, intoWalletId: to, balance });

  const swap = (id: Id) => (id === from ? to : id);
  return {
    ...state,
    wallets: state.wallets
      .filter((w) => w.id !== from)
      .map((w) => (w.id === to ? { ...w, balance: w.balance + balance } : w)),
    items: state.items.map((item) => {
      const paid = new Map<Id, number>();
      for (const p of item.paidBy ?? []) {
        paid.set(swap(p.walletId), (paid.get(swap(p.walletId)) ?? 0) + p.amount);
      }
      return {
        ...item,
        ownerWalletId: swap(item.ownerWalletId),
        ...(item.upkeepPayer && { upkeepPayer: repointPayer(item.upkeepPayer, from, to) }),
        ...(item.paidBy && {
          paidBy: [...paid].map(([walletId, amount]) => ({ walletId, amount })),
        }),
      };
    }),
    loans: state.loans.map((l) => ({ ...l, borrowerWalletId: swap(l.borrowerWalletId) })),
    expenses: state.expenses.map((e) => ({ ...e, payer: repointPayer(e.payer, from, to) })),
    log: balance
      ? [
          ...state.log,
          {
            month: state.month,
            text: `${dollars(balance)} moved as a wallet closed.`,
            lines: [
              { walletId: from, amount: -balance, label: 'Wallet closed', category: 'transfer' },
              { walletId: to, amount: balance, label: 'Wallet closed', category: 'transfer' },
            ],
          },
        ]
      : state.log,
  };
}
