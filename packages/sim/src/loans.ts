import {
  LOAN_PRODUCTS,
  RULES,
  type Cents,
  type GameState,
  type Id,
  type LedgerLine,
  type Loan,
} from '@homestead/shared';
import { commonWalletId, hasSkill } from './calc';
import { monthlyPayment } from './money';
import { dollars, refuse, type ActionResult } from './result';
import { isCount } from './validate';

export interface TakeLoanAction {
  type: 'takeLoan';
  loanType: keyof typeof LOAN_PRODUCTS;
  amount: Cents;
  /** Receives the money and makes the payments. Defaults to the common fund. */
  borrowerWalletId?: Id;
  cosignerIds?: Id[];
}
export interface PayOffLoanAction {
  type: 'payOffLoan';
  loanId: Id;
}

/** The terms on offer today. The borrow screen previews these. */
export function loanQuote(state: GameState, loanType: TakeLoanAction['loanType'], amount: Cents) {
  const product = LOAN_PRODUCTS[loanType];
  const discount = hasSkill(state, 'finance') ? RULES.skills.financeDiscountBps : 0;
  const aprBps = product.aprBps - discount;
  return {
    name: product.name,
    aprBps,
    termMonths: product.termMonths,
    payment: monthlyPayment(amount, aprBps, product.termMonths),
  };
}

const addToWallet = (state: GameState, walletId: Id, amount: Cents) =>
  state.wallets.map((w) => (w.id === walletId ? { ...w, balance: w.balance + amount } : w));

export function takeLoan(state: GameState, action: TakeLoanAction): ActionResult {
  if (!Object.hasOwn(LOAN_PRODUCTS, action.loanType)) return refuse('Unknown loan type.');
  if (!isCount(action.amount) || action.amount === 0) return refuse('Enter an amount above zero.');
  const borrower = action.borrowerWalletId ?? commonWalletId(state);
  if (!state.wallets.some((w) => w.id === borrower)) return refuse('Unknown wallet.');
  const cosignerIds = [...new Set(action.cosignerIds ?? [])];
  if (!cosignerIds.every((id) => state.people.some((p) => p.id === id))) {
    return refuse('Unknown co-signer.');
  }

  const { name, aprBps, termMonths, payment } = loanQuote(state, action.loanType, action.amount);
  const loan: Loan = {
    id: `l${state.nextId}`,
    name,
    type: action.loanType,
    principal: action.amount,
    balance: action.amount,
    payment,
    aprBps,
    termMonths,
    startMonth: state.month,
    borrowerWalletId: borrower,
    cosignerIds,
  };
  const line: LedgerLine = {
    walletId: borrower,
    amount: action.amount,
    label: name,
    category: 'loan',
    sourceId: loan.id,
  };

  return {
    ok: true,
    events: [{ type: 'loanTaken', loanId: loan.id, amount: action.amount }],
    state: {
      ...state,
      nextId: state.nextId + 1,
      loans: [...state.loans, loan],
      wallets: addToWallet(state, borrower, action.amount),
      log: [
        ...state.log,
        {
          month: state.month,
          text: `Borrowed ${dollars(action.amount)} (${name}, ${aprBps / 100}%).`,
          lines: [line],
        },
      ],
    },
  };
}

/** Clears the whole balance from the borrower's wallet, which must cover it in either mode. */
export function payOffLoan(state: GameState, action: PayOffLoanAction): ActionResult {
  const loan = state.loans.find((l) => l.id === action.loanId);
  if (!loan) return refuse('No such loan.');
  const wallet = state.wallets.find((w) => w.id === loan.borrowerWalletId);
  if (!wallet || wallet.balance < loan.balance) {
    return refuse(`Need ${dollars(loan.balance)} to pay off.`);
  }
  const line: LedgerLine = {
    walletId: wallet.id,
    amount: -loan.balance,
    label: `${loan.name} payoff`,
    category: 'loan',
    sourceId: loan.id,
  };
  return {
    ok: true,
    events: [{ type: 'loanPaidOff', loanId: loan.id, name: loan.name }],
    state: {
      ...state,
      loans: state.loans.filter((l) => l !== loan),
      wallets: addToWallet(state, wallet.id, -loan.balance),
      log: [...state.log, { month: state.month, text: `Paid off ${loan.name}.`, lines: [line] }],
    },
  };
}
