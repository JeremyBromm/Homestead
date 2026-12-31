import type { GameState, Id, Payer } from '@homestead/shared';

/** A whole number of cents, months and so on, zero or more. */
export const isCount = (n: number) => Number.isSafeInteger(n) && n >= 0;

/** Returns why `payer` can't be used, or null. */
export function payerProblem(state: GameState, payer: Payer): string | null {
  const exists = (id: Id) => state.wallets.some((w) => w.id === id);
  if (payer.type === 'wallet') return exists(payer.walletId) ? null : 'Unknown wallet.';
  const { split } = payer;
  const ids = 'walletIds' in split ? split.walletIds : split.shares.map((s) => s.walletId);
  if (!ids.length) return 'Pick who shares the cost.';
  if (!ids.every(exists)) return 'Unknown wallet.';
  if (new Set(ids).size !== ids.length) return 'A wallet is listed twice.';
  if (split.type === 'percent') {
    const shares = split.shares.map((s) => s.bps);
    if (!shares.every(isCount) || shares.reduce((a, b) => a + b, 0) !== 10_000) {
      return 'The shares must add up to 100%.';
    }
  }
  if (split.type === 'usage') {
    const units = split.shares.map((s) => s.units);
    if (units.some((u) => !(u >= 0 && Number.isFinite(u))) || !units.some((u) => u > 0)) {
      return 'The split needs some usage above zero.';
    }
  }
  return null;
}
