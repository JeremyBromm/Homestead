import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../src/cloud/pack';
import { createSync, type SyncState } from '../src/cloud/sync';
import type { Cloud, CloudSave } from '../src/cloud/types';
import { createGameStore, type SaveStorage } from '../src/store';

function fakeCloud() {
  let save: CloudSave | null = null;
  const photos = new Map<string, string>();
  const cloud: Cloud = {
    read: async () => save,
    write: async (next, from) => {
      if ((save?.revision ?? 0) !== from) throw { code: 'stale' };
      save = { ...next, revision: from + 1 };
    },
    readPhoto: async (key) => photos.get(key) ?? null,
    writePhoto: async (key, dataUrl) => void photos.set(key, dataUrl),
    deletePhoto: async (key) => void photos.delete(key),
  };
  return { cloud, photos, revision: () => save?.revision };
}

/** One phone or computer, with its own saves. */
async function device(cloud: Cloud, seed: number) {
  const data = new Map<string, string>();
  const storage: SaveStorage = {
    get: async (key) => data.get(key),
    set: async (key, value) => void data.set(key, value),
    del: async (key) => void data.delete(key),
  };
  let n = seed;
  const store = createGameStore(storage, () => n++);
  await store.getState().load();
  let state: SyncState = { status: 'off' };
  const sync = createSync({ store, storage, cloud, uid: 'dad', report: (s) => (state = s) });
  return {
    store,
    sync,
    state: () => state,
    month: () => store.getState().game!.month,
    play: () => {
      const { game, dispatch } = store.getState();
      // A waiting event would block the month.
      if (game!.pendingEvent) {
        for (const choice of [0, 1, 2]) {
          if (dispatch({ type: 'resolveEvent', choice })) break;
        }
      }
      expect(dispatch({ type: 'advanceMonth' })).not.toBeNull();
    },
  };
}

/** A cloud holding one month played on a first device. */
async function started() {
  const shared = fakeCloud();
  const phone = await device(shared.cloud, 1);
  phone.play();
  await phone.sync.sync();
  return { ...shared, phone };
}

describe('cloud saving', () => {
  it('keeps a long save small and intact', async () => {
    const text = JSON.stringify({ log: Array(5000).fill('Month closed: net $5,000 – ’') });
    const packed = await pack(text);
    expect(packed.length).toBeLessThan(text.length / 10);
    expect(await unpack(packed)).toBe(text);
  });

  it('brings a game and its photo to a new device without asking', async () => {
    const { cloud, phone } = await started();
    await phone.store.getState().setPhoto('data:plot');
    await phone.sync.sync();

    const tablet = await device(cloud, 500);
    await tablet.sync.sync();
    expect(tablet.state().status).toBe('saved');
    expect(tablet.store.getState().game).toEqual(phone.store.getState().game);
    expect(tablet.store.getState().photo).toBe('data:plot');
  });

  it('passes later changes back and forth', async () => {
    const { cloud, phone } = await started();
    const tablet = await device(cloud, 500);
    await tablet.sync.sync();

    tablet.play();
    await tablet.sync.sync();
    await phone.sync.sync();
    expect(phone.month()).toBe(2);
    expect(phone.state().status).toBe('saved');
  });

  it.each([
    ['cloud', 3],
    ['device', 2],
  ] as const)('asks when both changed, and keeps the %s game', async (which, month) => {
    const { cloud, phone, revision } = await started();
    const tablet = await device(cloud, 500);
    await tablet.sync.sync();
    phone.play();
    phone.play();
    await phone.sync.sync();
    tablet.play();

    await tablet.sync.sync();
    expect(tablet.state().status).toBe('choose');
    expect(tablet.month()).toBe(2);
    const before = revision();
    // Nothing is written while the question is open.
    tablet.play();
    await tablet.sync.sync();
    expect(revision()).toBe(before);

    await tablet.sync.choose(which);
    await phone.sync.sync();
    expect(tablet.state().status).toBe('saved');
    expect(phone.month()).toBe(which === 'cloud' ? month : tablet.month());
  });

  it('asks before replacing a game already played on a newly signed-in device', async () => {
    const { cloud, phone } = await started();
    const tablet = await device(cloud, 500);
    tablet.play();
    tablet.play();
    await tablet.sync.sync();
    expect(tablet.state().status).toBe('choose');
    await phone.sync.sync();
    expect(phone.month()).toBe(1);
  });

  it('removes a replaced photo from the cloud', async () => {
    const { phone, photos } = await started();
    await phone.store.getState().setPhoto('data:one');
    await phone.sync.sync();
    await phone.store.getState().setPhoto('data:two');
    await phone.sync.sync();
    expect([...photos.values()]).toEqual(['data:two']);
  });

  it.each([
    ['permission-denied', /family list/],
    ['unavailable', /saved later/],
  ])('explains %s', async (code, message) => {
    const { cloud } = fakeCloud();
    const phone = await device(
      {
        ...cloud,
        read: async () => {
          throw { code };
        },
      },
      1,
    );
    await phone.sync.sync();
    const state = phone.state();
    expect(state.status === 'problem' && state.message).toMatch(message);
  });
});
