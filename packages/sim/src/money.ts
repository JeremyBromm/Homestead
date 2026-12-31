import type { Bps, Cents } from '@homestead/shared';

/** Splits `total` in proportion to `weights`. The parts always add up to `total`. */
export function allocate(total: Cents, weights: readonly number[]): Cents[] {
  const sum = weights.reduce((a, w) => a + w, 0);
  if (!weights.length || sum <= 0 || weights.some((w) => w < 0)) {
    throw new Error('allocate needs non-negative weights with a positive sum');
  }
  const sign = total < 0 ? -1 : 1;
  const exact = weights.map((w) => (Math.abs(total) * w) / sum);
  const parts = exact.map(Math.floor);
  let left = Math.abs(total) - parts.reduce((a, p) => a + p, 0);
  // Leftover cents go to the largest remainders, earliest first on a tie.
  const order = exact
    .map((e, i) => ({ i, rem: e - Math.floor(e) }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    parts[i] = parts[i]! + 1;
    left--;
  }
  return parts.map((p) => p * sign);
}

export function monthlyPayment(principal: Cents, aprBps: Bps, termMonths: number): Cents {
  const r = aprBps / 120_000;
  return Math.round(r ? (principal * r) / (1 - (1 + r) ** -termMonths) : principal / termMonths);
}

export function monthlyInterest(balance: Cents, aprBps: Bps): Cents {
  return Math.round((balance * aprBps) / 120_000);
}
