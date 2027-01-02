import { createSampleGame, saveGame, type GameState } from '@homestead/sim';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { SAVE_KEY, createGameStore } from '../src/store';

vi.mock('../src/map/MapView', () => ({ MapView: () => null }));
// The Family tab also holds the account section, which has its own tests.
vi.mock('../src/panes/AccountSection', () => ({ AccountSection: () => null }));
afterEach(cleanup);

async function open(tab: string, change?: (game: GameState) => void) {
  const game = createSampleGame(1);
  change?.(game);
  const data = new Map([[SAVE_KEY, saveGame(game)]]);
  const store = createGameStore(
    { get: async (k) => data.get(k), set: async () => {}, del: async () => {} },
    () => 1,
  );
  render(<App store={store} />);
  fireEvent.click(await screen.findByRole('tab', { name: tab }));
  return { game: () => store.getState().game!, store };
}

const click = (name: string | RegExp, scope = screen as Pick<typeof screen, 'getByRole'>) =>
  fireEvent.click(scope.getByRole('button', { name }));
/** Type into a field and leave it. */
const type = (el: HTMLElement, value: string) => {
  fireEvent.change(el, { target: { value } });
  fireEvent.blur(el);
};
const card = (name: string) => within(screen.getByRole('region', { name }));

describe('the Family tab', () => {
  it('edits a person, and puts back a refused value', async () => {
    const { game } = await open('Family');
    const dad = card('Dad');
    const age = dad.getByLabelText<HTMLInputElement>('Age');
    type(age, '200');
    expect(game().people[0]!.age).toBe(52);
    expect(age.value).toBe('52');
    type(age, '');
    expect(game().people[0]!.age).toBe(52);
    type(age, '53');
    expect(game().people[0]!.age).toBe(53);

    click('Carpentry', dad);
    expect(game().people[0]!.skills.carpentry).toBe(0);
  });

  it('edits income and what goes to the common fund', async () => {
    const { game } = await open('Family');
    const dad = card('Dad');
    type(dad.getByLabelText('Amount ($)'), '4000');
    type(dad.getByLabelText('Share (%)'), '25');
    expect(game().incomeStreams[0]).toMatchObject({
      amount: 400_000,
      contribution: { type: 'percent', bps: 2_500 },
    });
  });

  it('moves someone to a new household with its own wallet', async () => {
    const { game } = await open('Family');
    fireEvent.change(card('Son').getByLabelText('Household'), { target: { value: 'new' } });
    expect(game().households.map((h) => h.name)).toContain('Son’s household');
    fireEvent.click(card('Son').getByLabelText('Has their own wallet'));
    expect(game().wallets.some((w) => w.owner.type === 'person')).toBe(true);
  });

  it('adds a person, and takes two taps to remove one', async () => {
    const { game } = await open('Family');
    click('Add a person');
    expect(game().people).toHaveLength(5);
    const added = card('New member');
    click('Remove person', added);
    expect(game().people).toHaveLength(5);
    click('Tap again to remove New member', added);
    expect(game().people).toHaveLength(4);
  });
});

describe('the Money tab', () => {
  it('borrows and pays off', async () => {
    const { game } = await open('Money');
    const cash = game().wallets[0]!.balance;
    click('Borrow');
    expect(game().wallets[0]!.balance).toBe(cash + 2_500_000);
    expect(screen.getByRole('status').textContent).toBe('$25,000 borrowed.');

    const loan = screen.getByText('Farm equipment', { selector: 'li b' }).closest('li')!;
    click('Pay off', within(loan));
    click('Pay $25,000', within(loan));
    expect(game().wallets[0]!.balance).toBe(cash);
  });

  it('adds a bill shared between the households', async () => {
    const { game } = await open('Money');
    click('Add a bill');
    type(screen.getByLabelText('Cost ($)'), '120.50');
    fireEvent.change(screen.getByLabelText('Paid by'), { target: { value: 'split:equal' } });
    expect(game().expenses[0]).toMatchObject({
      amount: 12_050,
      payer: { type: 'split', split: { type: 'equal' } },
    });
    expect(screen.getByText('New bill', { selector: 'li span' })).toBeTruthy();
  });

  it('only lets balances be edited in planning mode', async () => {
    await open('Money');
    expect(screen.queryByLabelText('Common fund ($)')).toBeNull();
    cleanup();
    const { game } = await open('Money', (g) => (g.mode = 'plan'));
    type(screen.getByLabelText('Common fund ($)'), '5000');
    expect(game().wallets[0]!.balance).toBe(500_000);
  });

  it('charts the cash once a month has passed', async () => {
    await open('Money');
    expect(screen.getByText('Advance a month to start the chart.')).toBeTruthy();
    click(/next month/i);
    expect(screen.getByRole('img', { name: /last 1 months/ })).toBeTruthy();
  });
});

describe('the Market and Log tabs', () => {
  it('changes a price in dollars', async () => {
    const { game } = await open('Market');
    type(screen.getByLabelText('Eggs, farm-direct ($ per dozen)'), '6.25');
    expect(game().market.eggs.price).toBe(625);
    type(screen.getByLabelText('Hay ($ per small bale)'), '0');
    expect(game().market.hay.price).toBe(900);
  });

  it('lists the log, newest first', async () => {
    await open('Log');
    click(/next month/i);
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows[0]).toMatch(/^Jan 2027/);
    expect(rows.at(-1)).toMatch(/Sample homestead loaded/);
  });
});
