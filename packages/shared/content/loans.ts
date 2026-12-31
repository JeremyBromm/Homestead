import type { Bps, LoanType } from '../src/types';

export interface LoanProduct {
  name: string;
  aprBps: Bps;
  termMonths: number;
}

/** Construction loans are draw-based and arrive with construction phases. */
export const LOAN_PRODUCTS: Record<Exclude<LoanType, 'construction'>, LoanProduct> = {
  equipment: { name: 'Farm equipment', aprBps: 850, termMonths: 60 },
  mortgage: { name: 'Mortgage', aprBps: 650, termMonths: 360 },
  land: { name: 'Land loan', aprBps: 725, termMonths: 180 },
  personal: { name: 'Personal', aprBps: 1200, termMonths: 36 },
};
