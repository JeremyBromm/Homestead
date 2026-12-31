import { describe, expect, it } from 'vitest';
import {
  LOAN_PRODUCTS,
  applyAction,
  calcMonth,
  createRng,
  loanQuote,
  type Action,
  type GameState,
  type TakeLoanAction,
} from '../src';
import { clone, emptyGame } from './helpers';
import { loadPrototype } from './prototypeOracle';

const act = (s: GameState, a: Action) => {
  const before = clone(s);
  const result = applyAction(s, a, createRng(1));
  expect(s, 'input state is not modified').toEqual(before);
  return result;
};
const ok = (s: GameState, a: Action) => {
  const result = act(s, a);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};
const borrow = (amount: number, loanType: TakeLoanAction['loanType'] = 'mortgage'): Action => ({
  type: 'takeLoan',
  loanType,
  amount,
});
const types = Object.keys(LOAN_PRODUCTS) as TakeLoanAction['loanType'][];
const withFinance = () =>
  ok(emptyGame(), {
    type: 'addPerson',
    name: 'Mo',
    age: 40,
    newHousehold: 'H',
    hoursPerWeek: 0,
    skills: { finance: 1 },
  });

describe('loan terms', () => {
  it('match the prototype for every type, with and without the finance skill', () => {
    const proto = loadPrototype();
    for (const s of [emptyGame(), withFinance()]) {
      for (const type of types) {
        const quote = loanQuote(s, type, 2_500_000);
        const { aprBps, termMonths } = LOAN_PRODUCTS[type];
        const expectedBps = s.people.length ? aprBps - 50 : aprBps;
        expect(quote.aprBps).toBe(expectedBps);
        const dollars = proto.payment(25_000, expectedBps / 100, termMonths / 12);
        expect(quote.payment).toBe(Math.round(dollars * 100));
      }
    }
  });
});

describe('takeLoan', () => {
  it('credits the borrower, records the terms and logs it', () => {
    const s = ok({ ...emptyGame(), month: 4 }, borrow(25_000_000));
    expect(s.wallets[0]!.balance).toBe(25_000_000);
    expect(s.loans).toMatchObject([
      { id: 'l1', balance: 25_000_000, payment: 158_017, aprBps: 650, startMonth: 4 },
    ]);
    expect(s.log.at(-1)!.text).toBe('Borrowed $250,000 (Mortgage, 6.5%).');
  });

  it('refuses bad amounts, wallets, types and co-signers', () => {
    const s = emptyGame();
    const bad: Partial<TakeLoanAction>[] = [
      { amount: 0 },
      { amount: -5 },
      { amount: 10.5 },
      { borrowerWalletId: 'no' },
      { cosignerIds: ['nobody'] },
      { loanType: 'construction' as 'land' },
    ];
    for (const change of bad) {
      expect(act(s, { ...(borrow(100) as TakeLoanAction), ...change }).ok).toBe(false);
    }
  });

  it('keeps two loans of the same type on separate lines', () => {
    const s = ok(ok(emptyGame(), borrow(1_000_000)), borrow(2_000_000));
    const lines = calcMonth(s).lines.filter((l) => l.category === 'loan');
    expect(lines.map((l) => l.sourceId)).toEqual(['l1', 'l2']);
  });
});

describe('paying a loan down', () => {
  it.each(types)('a %s loan ends at exactly zero on its last month', (type) => {
    let s = ok(emptyGame(), borrow(3_333_333, type));
    const { termMonths } = LOAN_PRODUCTS[type];
    for (let m = 0; m < termMonths; m++) {
      expect(s.loans, `month ${m}`).toHaveLength(1);
      // Not `ok`: copying a state with a 30-year log every month is slow.
      const result = applyAction(s, { type: 'advanceMonth' }, createRng(1));
      if (!result.ok) throw new Error(result.reason);
      s = result.state;
    }
    expect(s.loans).toEqual([]);
  });
});

describe('payOffLoan', () => {
  const taken = () => ok(emptyGame(), borrow(1_000_000, 'personal'));
  const payOff: Action = { type: 'payOffLoan', loanId: 'l1' };

  it('takes exactly the balance and removes the loan', () => {
    const later = ok(ok(taken(), { type: 'setCash', walletId: 'common', balance: 2_000_000 }), {
      type: 'advanceMonth',
    });
    const s = ok(later, payOff);
    expect(s.loans).toEqual([]);
    expect(s.wallets[0]!.balance).toBe(later.wallets[0]!.balance - later.loans[0]!.balance);
    expect(s.log.at(-1)!.text).toBe('Paid off Personal.');
  });

  it('is refused when the borrower is short, even in planning mode', () => {
    const s = ok(taken(), { type: 'setCash', walletId: 'common', balance: 999_999 });
    expect(act(s, payOff)).toEqual({ ok: false, reason: 'Need $10,000 to pay off.' });
    expect(act(s, { type: 'payOffLoan', loanId: 'l9' }).ok).toBe(false);
  });
});
