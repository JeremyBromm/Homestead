import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { SAVE_KEY, createGameStore } from '../src/store';

vi.mock('../src/map/MapView', () => ({ MapView: () => null }));
afterEach(cleanup);

async function open() {
  const data = new Map<string, string>();
  const store = createGameStore(
    {
      get: async (k) => data.get(k),
      set: async (k, v) => void data.set(k, v),
      del: async (k) => void data.delete(k),
    },
    () => 1,
  );
  render(<App store={store} />);
  fireEvent.click(await screen.findByRole('button', { name: 'New' }));
  return { data, store, game: () => store.getState().game! };
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('a new game', () => {
  it('leaves the old one alone on cancel', async () => {
    const { game } = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(game().name).toBe('Willow Creek');
  });

  it('replaces the game, keeps the family, and saves', async () => {
    const { data, game } = await open();
    const family = game().people.map((p) => p.name);
    fireEvent.click(screen.getByRole('tab', { name: 'Log' }));
    type('Homestead name', 'Cedar Hollow');
    type('Plot size (acres)', '12');
    type('Starting cash ($)', '80000');
    type('Mode', 'plan');
    type('Money', 'common');
    fireEvent.click(screen.getByRole('button', { name: 'Replace and start' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(game()).toMatchObject({
      name: 'Cedar Hollow',
      plot: { acres: 12 },
      mode: 'plan',
      moneyMode: 'common',
      month: 0,
      items: [],
      loans: [],
    });
    expect(game().wallets[0]!.balance).toBe(8_000_000);
    expect(game().people.map((p) => p.name)).toEqual(family);
    // The screen starts over.
    expect(screen.getByRole('tab', { name: 'Build' }).getAttribute('aria-selected')).toBe('true');
    expect(JSON.parse(data.get(SAVE_KEY)!).name).toBe('Cedar Hollow');
  });
});
