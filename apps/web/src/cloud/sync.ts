// Keeps this device's game and the cloud copy the same, without Firebase, so it can be
// tested. Neither copy is ever replaced without asking if both have changed.
import { loadGame, saveGame, type GameState } from '@homestead/sim';
import { MAX_PHOTO } from '../map/photo';
import type { SaveStorage, createGameStore } from '../store';
import { pack, unpack } from './pack';
import type { Cloud, CloudSave } from './types';

export const META_KEY = 'homestead-cloud';

export type SyncState =
  | { status: 'off' | 'saving' | 'saved' }
  | { status: 'problem'; message: string }
  /** Both copies changed; the player picks one. */
  | { status: 'choose'; cloud: GameState };

/** What this device knew the last time the two matched. */
interface Meta {
  uid: string;
  revision: number;
  hash: string;
  photo?: string;
}

function hashOf(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${text.length}:${h >>> 0}`;
}

function problemText(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'permission-denied') {
    return 'This account isn’t on the family list, so your game stays on this device.';
  }
  return 'Couldn’t reach the cloud. Your game is safe on this device and will be saved later.';
}

export function createSync({
  store,
  storage,
  cloud,
  uid,
  report,
}: {
  store: ReturnType<typeof createGameStore>;
  storage: SaveStorage;
  cloud: Cloud;
  uid: string;
  report: (state: SyncState) => void;
}) {
  let stopped = false;
  let waiting: { remote: CloudSave; game: GameState } | null = null;
  let queue = Promise.resolve();

  const tell = (state: SyncState) => {
    if (!stopped) report(state);
  };
  const local = () => saveGame(store.getState().game!);

  async function readMeta(): Promise<Meta | null> {
    const text = await storage.get(META_KEY).catch(() => undefined);
    const meta = text ? (JSON.parse(text) as Meta) : null;
    return meta?.uid === uid ? meta : null;
  }

  async function matched(revision: number, text: string, photo: string | undefined) {
    const meta: Meta = { uid, revision, hash: hashOf(text), ...(photo && { photo }) };
    await storage.set(META_KEY, JSON.stringify(meta));
    store.getState().clearPlaceholder();
    tell({ status: 'saved' });
  }

  async function push(from: number, oldPhoto: string | undefined) {
    tell({ status: 'saving' });
    const { game, photo } = store.getState();
    const text = saveGame(game!);
    const key = game!.plot.photo?.assetKey;
    // The photo goes first, so the saved game never points at a missing one.
    if (key && key !== oldPhoto && photo && photo.length <= MAX_PHOTO) {
      await cloud.writePhoto(key, photo);
    }
    await cloud.write(
      { name: game!.name.slice(0, 80) || 'Homestead', data: await pack(text) },
      from,
    );
    await matched(from + 1, text, key);
    if (oldPhoto && oldPhoto !== key) await cloud.deletePhoto(oldPhoto).catch(() => {});
  }

  /** False if the game changed here while the cloud one was on its way. */
  async function pull(remote: CloudSave, game: GameState, before: string): Promise<boolean> {
    const key = game.plot.photo?.assetKey;
    const photo = key ? await cloud.readPhoto(key) : null;
    if (stopped || local() !== before) return false;
    await store.getState().replace(game, photo);
    await matched(remote.revision, saveGame(game), key);
    return true;
  }

  async function once() {
    if (stopped || waiting || !store.getState().game) return;
    const remote = await cloud.read();
    const meta = await readMeta();
    if (stopped) return;
    const text = local();
    const { placeholder } = store.getState();
    if (!remote) return push(0, undefined);

    const loaded = loadGame(await unpack(remote.data));
    if (!loaded.ok) return tell({ status: 'problem', message: `Cloud save: ${loaded.reason}` });
    const theirs = saveGame(loaded.state);
    const key = loaded.state.plot.photo?.assetKey;
    // A stand-in sample is not a game this device has played on from the cloud's.
    const known = placeholder === null ? meta : null;

    if (theirs === text) return matched(remote.revision, text, key);
    if (known?.revision === remote.revision) return push(remote.revision, key);
    if (text === placeholder || known?.hash === hashOf(text)) {
      if (!(await pull(remote, loaded.state, text))) return once();
      return;
    }
    waiting = { remote, game: loaded.state };
    tell({ status: 'choose', cloud: loaded.state });
  }

  /** One at a time, so two writes never race each other. */
  function run(step: () => Promise<void>): Promise<void> {
    queue = queue
      .then(step)
      .catch((error: unknown) => {
        // Someone else wrote first: look again.
        if ((error as { code?: string } | null)?.code === 'stale') return once();
        throw error;
      })
      .catch((error: unknown) => tell({ status: 'problem', message: problemText(error) }));
    return queue;
  }

  return {
    sync: () => run(once),
    choose: (which: 'cloud' | 'device') =>
      run(async () => {
        if (!waiting) return;
        const { remote, game } = waiting;
        waiting = null;
        if (which === 'device') {
          return push(remote.revision, game.plot.photo?.assetKey);
        }
        if (!(await pull(remote, game, local()))) return once();
      }),
    stop: () => {
      stopped = true;
    },
  };
}
