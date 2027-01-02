import { createSampleGame, loadGame, saveGame } from '@homestead/sim';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { pack, unpack } from '../src/cloud/pack';
import { createSharedStore } from '../src/cloud/sharedStore';
import { createSession, SHARED } from '../src/cloud/session';
import type { AccountService, HomeCopy, Room } from '../src/cloud/types';
import { SAVE_KEY, createGameStore } from '../src/store';

vi.mock('../src/map/MapView', () => ({ MapView: () => null }));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** Waits for saves to travel; packing and checking them is slow on a busy machine. */
const until = (check: () => unknown) => vi.waitFor(check, { timeout: 10_000 });

/** A homestead in memory, which tells every watcher about each change. */
async function fakeHome() {
  let copy: HomeCopy = {
    id: 'h',
    name: 'Willow Creek',
    ownerUid: 'dad',
    memberEmails: ['dad@example.com'],
    data: await pack(saveGame(createSampleGame(1))),
    revision: 1,
  };
  const watchers = new Set<(c: HomeCopy) => void>();
  const photos = new Map<string, string>();
  const control = { offline: false, fail: () => {} };
  const publish = (next: Partial<HomeCopy>) => {
    copy = { ...copy, ...next, revision: copy.revision + 1 };
    for (const watcher of watchers) watcher(copy);
  };
  const room: Room = {
    watch: (next, failed) => {
      control.fail = () => failed({ code: 'permission-denied' });
      watchers.add(next);
      next(copy);
      return () => watchers.delete(next);
    },
    async change(to) {
      if (control.offline) throw { code: 'unavailable' };
      for (;;) {
        const from = copy.revision;
        const data = await to(copy);
        // Someone else wrote meanwhile: try again on their copy.
        if (copy.revision !== from) continue;
        publish({ data });
        return { data, revision: copy.revision };
      }
    },
    setMembers: async (memberEmails) => publish({ memberEmails }),
    readPhoto: async (key) => photos.get(key) ?? null,
    writePhoto: async (key, dataUrl) => void photos.set(key, dataUrl),
  };
  const game = async () => {
    const loaded = loadGame(await unpack(copy.data));
    if (!loaded.ok) throw new Error(loaded.reason);
    return loaded.state;
  };
  return { room, game, control, members: () => copy.memberEmails };
}

async function player(room: Room) {
  const lost = vi.fn();
  const shared = createSharedStore(room, () => 1, { info: () => {}, lost });
  shared.start();
  await until(() => expect(shared.store.getState().game).not.toBeNull());
  return { ...shared.store.getState(), state: () => shared.store.getState(), lost };
}

describe('a shared homestead', () => {
  it('shows one player’s changes to the other, photo and all', async () => {
    const { room } = await fakeHome();
    const dad = await player(room);
    const kid = await player(room);

    await dad.setPhoto('data:plot');
    dad.dispatch({ type: 'advanceMonth' });
    await until(() => expect(kid.state().game!.month).toBe(1));
    await until(() => expect(kid.state().photo).toBe('data:plot'));
    expect(kid.state().game).toEqual(dad.state().game);
  });

  it('ends a month only once when two press together', async () => {
    const { room, game } = await fakeHome();
    const dad = await player(room);
    const kid = await player(room);

    dad.dispatch({ type: 'advanceMonth' });
    kid.dispatch({ type: 'advanceMonth' });
    // Either one may get there first; the other is told.
    const notices = () => `${dad.state().notice} ${kid.state().notice}`;
    await until(() => expect(notices()).toMatch(/already ended/));
    await until(() => expect(kid.state().game!.month).toBe(1));
    await until(() => expect(dad.state().game!.month).toBe(1));
    expect((await game()).month).toBe(1);
  });

  it('keeps both of two different moves made together', async () => {
    const { room, game } = await fakeHome();
    const dad = await player(room);
    const kid = await player(room);
    const before = (await game()).items.length;
    const move = { type: 'place', templateId: 'garden', x: 10, y: 10 } as const;
    const ownerWalletId = dad.state().game!.wallets[0]!.id;

    dad.dispatch({ ...move, ownerWalletId });
    kid.dispatch({ ...move, x: 60, ownerWalletId });
    await until(async () => expect((await game()).items.length).toBe(before + 2));
    await until(() => expect(dad.state().game!.items.length).toBe(before + 2));
  });

  it('puts the game back if a change cannot be sent', async () => {
    const { room, control } = await fakeHome();
    const dad = await player(room);
    control.offline = true;
    dad.dispatch({ type: 'advanceMonth' });
    await until(() => expect(dad.state().notice).toMatch(/needs the internet/));
    expect(dad.state().game!.month).toBe(0);
  });

  it('says when it is no longer open to a player', async () => {
    const { room, control } = await fakeHome();
    const dad = await player(room);
    control.fail();
    expect(dad.lost).toHaveBeenCalled();
  });
});

describe('playing together', () => {
  it('opens a shared homestead, invites someone and goes back to the own game', async () => {
    const { room, members } = await fakeHome();
    const own = createSampleGame(1);
    own.name = 'My own place';
    const data = new Map([[SAVE_KEY, saveGame(own)]]);
    const storage = {
      get: async (k: string) => data.get(k),
      set: async (k: string, v: string) => void data.set(k, v),
      del: async (k: string) => void data.delete(k),
    };
    const service: AccountService = {
      watch: (listener) => {
        listener({ uid: 'dad', email: 'Dad@example.com' });
        return () => {};
      },
      signIn: async () => {},
      signOut: async () => {},
      cloud: () => ({
        read: async () => null,
        write: async () => {},
        readPhoto: async () => null,
        writePhoto: async () => {},
        deletePhoto: async () => {},
      }),
      homes: () => ({
        list: async () => [
          { id: 'h', name: 'Willow Creek', ownerUid: 'dad', memberEmails: members() },
        ],
        create: async () => 'h',
        room: () => room,
      }),
    };
    const store = createGameStore(storage, () => 1);
    const session = createSession(store, storage, async () => service, 0);
    render(<App store={store} session={session} />);

    fireEvent.click(await screen.findByRole('tab', { name: 'Family' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open Willow Creek' }));
    expect(await screen.findByText(/· Shared/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
    expect(localStorage.getItem(SHARED)).toBe('h');

    fireEvent.click(screen.getByRole('tab', { name: 'Family' }));
    fireEvent.change(await screen.findByLabelText('Invite by Google email'), {
      target: { value: ' Kid@Example.com ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }));
    expect(await screen.findByText('kid@example.com')).toBeTruthy();
    expect(members()).toEqual(['dad@example.com', 'kid@example.com']);

    fireEvent.click(screen.getByRole('button', { name: 'Back to my own game' }));
    expect(await screen.findByText('My own place')).toBeTruthy();
    expect(localStorage.getItem(SHARED)).toBeNull();
    // The shared game never touched the one on this device.
    expect(JSON.parse(data.get(SAVE_KEY)!).name).toBe('My own place');
  });
});
