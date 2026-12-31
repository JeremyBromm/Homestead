import { createSampleGame, saveGame } from '@homestead/sim';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { BACKUP_KEY, SAVE_KEY, createGameStore, type SaveStorage } from '../src/store';

// jsdom has no WebGL, so the Pixi scene is left out.
vi.mock('../src/map/MapScene', () => ({ MapScene: () => null }));

afterEach(cleanup);

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: SaveStorage = {
    get: async (key) => data.get(key),
    set: async (key, value) => void data.set(key, value),
    del: async (key) => void data.delete(key),
  };
  return { data, storage };
}
const start = async (storage: SaveStorage) => {
  const store = createGameStore(storage, () => 1);
  await store.getState().load();
  return store;
};

describe('the heads-up display', () => {
  it('shows the sample, advances a month and saves it', async () => {
    const { data, storage } = memory();
    render(<App store={createGameStore(storage, () => 1)} />);

    expect(await screen.findByText('Willow Creek')).toBeTruthy();
    expect(screen.getByText(/Jan 2027 · Challenge · Normal/)).toBeTruthy();
    expect(screen.getByText('+$5,667')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /next month/i }));
    expect(screen.getByText(/Feb 2027 · Challenge/)).toBeTruthy();
    expect(screen.getByText(/Jan closed: \+\$5,667\./)).toBeTruthy();
    await waitFor(() => expect(JSON.parse(data.get(SAVE_KEY)!).month).toBe(1));
  });

  it('asks for a decision before the next month', async () => {
    const game = createSampleGame(1);
    game.pendingEvent = { eventId: 'truck', severity: 1 };
    const { storage } = memory({ [SAVE_KEY]: saveGame(game) });
    render(<App store={createGameStore(storage, () => 1)} />);

    expect(await screen.findByRole('dialog', { name: 'Truck broke down' })).toBeTruthy();
    const next = screen.getByRole<HTMLButtonElement>('button', { name: /next month/i });
    expect(next.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /fix it/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(next.disabled).toBe(false);
  });
});

describe('device saves', () => {
  it('reopens the saved game', async () => {
    const { storage } = memory();
    const first = await start(storage);
    first.getState().dispatch({ type: 'advanceMonth' });
    const second = await start(storage);
    expect(second.getState().game).toEqual(first.getState().game);
  });

  it('keeps a copy of a save it cannot read', async () => {
    const { data, storage } = memory({ [SAVE_KEY]: '{broken' });
    const store = await start(storage);
    expect(store.getState().notice).toMatch(/cannot be read/);
    expect(data.get(BACKUP_KEY)).toBe('{broken');
  });

  it('writes nothing if saves cannot be read at all', async () => {
    let writes = 0;
    const store = await start({
      get: async () => {
        throw new Error('blocked');
      },
      set: async () => void writes++,
      del: async () => void writes++,
    });
    store.getState().dispatch({ type: 'advanceMonth' });
    expect(store.getState().game!.month).toBe(1);
    expect(writes).toBe(0);
  });
});

describe('the plot photo', () => {
  it('is saved, reopened, replaced and removed', async () => {
    const { data, storage } = memory();
    const store = await start(storage);
    await store.getState().setPhoto('data:one');
    const first = store.getState().game!.plot.photo!.assetKey;
    expect(data.get(first)).toBe('data:one');
    expect((await start(storage)).getState().photo).toBe('data:one');

    await store.getState().setPhoto('data:two');
    expect(data.has(first)).toBe(false);
    await store.getState().setPhoto(null);
    expect(store.getState().game!.plot.photo).toBeUndefined();
    expect([...data.keys()]).toEqual([SAVE_KEY]);
  });

  it('is not applied if the device cannot store it', async () => {
    const { storage } = memory();
    const store = await start({
      ...storage,
      set: async (key, value) => {
        if (key !== SAVE_KEY) throw new Error('full');
        await storage.set(key, value);
      },
    });
    await store.getState().setPhoto('data:big');
    expect(store.getState().game!.plot.photo).toBeUndefined();
    expect(store.getState().notice).toMatch(/Couldn’t save that photo/);
  });
});
