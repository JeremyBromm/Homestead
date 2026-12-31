import {
  LOAN_PRODUCTS,
  calcMonth,
  loanQuote,
  type Expense,
  type GameState,
  type Payer,
  type TakeLoanAction,
} from '@homestead/sim';
import { useState } from 'react';
import { dateText, money, signedMoney, walletName } from '../format';
import { ConfirmButton } from './ConfirmButton';
import type { Dispatch } from './FamilyPane';
import { Field } from './Field';

const CHART_MONTHS = 36;
const EQUAL = 'split:equal';
const BY_INCOME = 'split:incomeShare';
const CUSTOM = 'split:custom';

const toCents = (dollarsText: string) => Math.round(Number(dollarsText) * 100);

function payerValue(payer: Payer): string {
  if (payer.type === 'wallet') return payer.walletId;
  if (payer.split.type === 'equal') return EQUAL;
  return payer.split.type === 'incomeShare' ? BY_INCOME : CUSTOM;
}

/** Splits are between the households; with none, everyone's share is the common fund. */
function payerFor(game: GameState, value: string): Payer {
  const households = game.wallets.filter((w) => w.owner.type === 'household');
  const walletIds = (households.length ? households : game.wallets).map((w) => w.id);
  if (value === EQUAL) return { type: 'split', split: { type: 'equal', walletIds } };
  if (value === BY_INCOME) return { type: 'split', split: { type: 'incomeShare', walletIds } };
  return { type: 'wallet', walletId: value };
}

function ComingUp({ game }: { game: GameState }) {
  const { lines, net, laborFactor } = calcMonth(game);
  // One row per item, however many wallets share it.
  const rows = new Map<string, number>();
  for (const l of lines) rows.set(l.label, (rows.get(l.label) ?? 0) + l.amount);
  return (
    <section className="card">
      <h2>Coming up: {dateText(game)}</h2>
      <ul>
        {[...rows].map(([label, amount]) => (
          <li key={label}>
            <span>{label}</span>
            <b className={amount < 0 ? 'bad' : 'good'}>{signedMoney(amount)}</b>
          </li>
        ))}
        <li>
          <b>Net</b>
          <b className={net < 0 ? 'bad' : 'good'}>{signedMoney(net)}</b>
        </li>
      </ul>
      {laborFactor < 1 && (
        <p className="bad">Short of hands: farm output at {Math.round(laborFactor * 100)}%.</p>
      )}
    </section>
  );
}

function Borrow({ game, dispatch }: { game: GameState; dispatch: Dispatch }) {
  const [loanType, setLoanType] = useState<TakeLoanAction['loanType']>('equipment');
  const [amount, setAmount] = useState('25000');
  const [borrower, setBorrower] = useState('');
  const borrowerId = (game.wallets.find((w) => w.id === borrower) ?? game.wallets[0]!).id;
  const cents = toCents(amount);
  const quote = loanQuote(game, loanType, cents > 0 ? cents : 0);
  return (
    <section className="card form">
      <h2>Take a loan</h2>
      <div className="pair">
        <label>
          Amount ($)
          <input
            type="number"
            inputMode="decimal"
            step="1000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          Loan type
          <select
            value={loanType}
            onChange={(e) => setLoanType(e.target.value as TakeLoanAction['loanType'])}
          >
            {Object.entries(LOAN_PRODUCTS).map(([key, p]) => (
              <option key={key} value={key}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Borrower
        <select value={borrowerId} onChange={(e) => setBorrower(e.target.value)}>
          {game.wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {walletName(game, w)}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">
        {money(quote.payment)}/mo at {quote.aprBps / 100}% for {quote.termMonths / 12} years
      </p>
      <button
        className="primary"
        onClick={() =>
          dispatch({ type: 'takeLoan', loanType, amount: cents, borrowerWalletId: borrowerId })
        }
      >
        Borrow
      </button>
    </section>
  );
}

function ExpenseEditor({
  game,
  expense,
  dispatch,
}: {
  game: GameState;
  expense: Expense;
  dispatch: Dispatch;
}) {
  const save = (change: Partial<Expense>) =>
    dispatch({ type: 'setExpense', expense: { ...expense, ...change } }) !== null;
  return (
    <fieldset className="sub">
      <legend>{expense.name}</legend>
      <div className="pair">
        <Field label="Bill" value={expense.name} onCommit={(name) => save({ name })} />
        <Field
          label="Cost ($)"
          type="number"
          value={expense.amount / 100}
          onCommit={(v) => save({ amount: toCents(v) })}
        />
      </div>
      <div className="pair">
        <label>
          How often
          <select
            value={expense.frequency}
            onChange={(e) => save({ frequency: e.target.value as Expense['frequency'] })}
          >
            <option value="monthly">Monthly</option>
            <option value="annual">Yearly</option>
          </select>
        </label>
        <label>
          Paid by
          <select
            value={payerValue(expense.payer)}
            onChange={(e) => save({ payer: payerFor(game, e.target.value) })}
          >
            {game.wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {walletName(game, w)}
              </option>
            ))}
            <option value={EQUAL}>Households, equally</option>
            <option value={BY_INCOME}>Households, by income</option>
            {payerValue(expense.payer) === CUSTOM && <option value={CUSTOM}>Custom split</option>}
          </select>
        </label>
      </div>
      <ConfirmButton
        label="Remove bill"
        confirm="Tap again to remove"
        onConfirm={() => dispatch({ type: 'removeExpense', expenseId: expense.id })}
      />
    </fieldset>
  );
}

function CashChart({ game }: { game: GameState }) {
  const totals = game.history.slice(-CHART_MONTHS).map((h) => ({
    month: h.month,
    total: Object.values(h.balances).reduce((a, b) => a + b, 0),
  }));
  const max = Math.max(1, ...totals.map((t) => Math.abs(t.total)));
  const last = totals.at(-1);
  return (
    <section className="card">
      <h2>Cash over time</h2>
      {last ? (
        <div
          className="bars"
          role="img"
          aria-label={`All wallets, last ${totals.length} months, ending ${money(last.total)}`}
        >
          {totals.map((t) => (
            <i
              key={t.month}
              className={t.total < 0 ? 'under' : ''}
              style={{ height: `${(Math.abs(t.total) / max) * 100}%` }}
              title={`${dateText(game, t.month)}: ${money(t.total)}`}
            />
          ))}
        </div>
      ) : (
        <p className="muted">Advance a month to start the chart.</p>
      )}
    </section>
  );
}

export function MoneyPane({ game, dispatch }: { game: GameState; dispatch: Dispatch }) {
  return (
    <>
      <section className="card form">
        <h2>Wallets</h2>
        {game.wallets.map((w) =>
          game.mode === 'plan' ? (
            <Field
              key={w.id}
              label={`${walletName(game, w)} ($)`}
              type="number"
              value={w.balance / 100}
              onCommit={(v) =>
                dispatch({ type: 'setCash', walletId: w.id, balance: toCents(v) }) !== null
              }
            />
          ) : (
            <div className="row" key={w.id}>
              <span>{walletName(game, w)}</span>
              <b className={w.balance < 0 ? 'bad' : ''}>{money(w.balance)}</b>
            </div>
          ),
        )}
      </section>
      <ComingUp game={game} />
      <Borrow game={game} dispatch={dispatch} />
      {game.loans.length > 0 && (
        <section className="card">
          <h2>Loans</h2>
          <ul>
            {game.loans.map((l) => (
              <li key={l.id} className="loan">
                <span>
                  <b>{l.name}</b> · {l.aprBps / 100}% · {money(l.payment)}/mo · {money(l.balance)}{' '}
                  left
                </span>
                <ConfirmButton
                  label="Pay off"
                  confirm={`Pay ${money(l.balance)}`}
                  onConfirm={() => dispatch({ type: 'payOffLoan', loanId: l.id })}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card form">
        <h2>Bills</h2>
        {game.expenses.map((e) => (
          <ExpenseEditor key={e.id} game={game} expense={e} dispatch={dispatch} />
        ))}
        <button
          className="small"
          onClick={() =>
            dispatch({
              type: 'setExpense',
              expense: {
                name: 'New bill',
                amount: 0,
                frequency: 'monthly',
                startMonth: game.month,
                payer: { type: 'wallet', walletId: game.wallets[0]!.id },
              },
            })
          }
        >
          Add a bill
        </button>
      </section>
      <CashChart game={game} />
    </>
  );
}
