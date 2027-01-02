// A game store whose game lives in a shared homestead. A move shows at once, then is
// applied again to the latest shared copy in a transaction, which has the last word.
import {
  applyAction,
  createRng,
  loadGame,
  saveGame,
  type Action,
  type GameState,
} from '@homestead/sim';
import { createStore } from 'zustand/vanilla';
import { describe, type GameStore } from '../store';
import { pack, unpack } from './pack';
import type { HomeInfo, Room } from './types';

const OFFLINE = 'The shared homestead needs the internet. That change wasn’t saved.';

/** A change the latest shared game no longer allows. */
class Refused extends Error {}

interface Pending {
  action: Action;
  /** The month the player was looking at. */
  month: number;
}

function apply(game: GameState, action: Action) {
  return applyAction(game, action, createRng(game.rngState));
}

async function open(data: string): Promise<GameState> {
  const loaded = loadGame(await unpack(data));
  if (!loaded.ok) throw new Refused(loaded.reason);
  return loaded.state;
}

export function createSharedStore(
  room: Room,
  newSeed: () => number,
  on: { info: (info: HomeInfo) => void; lost: () => void },
) {
  /** The latest copy known to be shared, and its revision. */
  let server: GameState | null = null;
  let revision = 0;
  let pending: Pending[] = [];
  let sending = false;
  let stopped = false;
  let photoKey: string | undefined;

  /** The shared game with the changes still on their way laid over it. */
  function show(notice?: string) {
    if (!server) return;
    let game = server;
    for (const { action } of pending) {
      const result = apply(game, action);
      if (result.ok) game = result.state;
    }
    store.setState({ game, ...(notice && { notice }) });
    void showPhoto(game.plot.photo?.assetKey);
  }

  async function showPhoto(key: string | undefined) {
    if (key === photoKey) return;
    photoKey = key;
    const photo = key ? await room.readPhoto(key).catch(() => null) : null;
    if (key === photoKey) store.setState({ photo });
  }

  function confirm(game: GameState, at: number) {
    if (at <= revision) return;
    server = game;
    revision = at;
  }

  const store = createStore<GameStore>()((set, get) => {
    async function send() {
      if (sending) return;
      sending = true;
      while (pending.length && !stopped) {
        const { action, month } = pending[0]!;
        try {
          let result: GameState;
          const written = await room.change(async (current) => {
            const latest = await open(current.data);
            if (action.type === 'advanceMonth' && latest.month !== month) {
              throw new Refused('Someone else already ended that month.');
            }
            const applied = apply(latest, action);
            if (!applied.ok) throw new Refused(applied.reason);
            result = applied.state;
            return pack(saveGame(result));
          });
          pending.shift();
          confirm(result!, written.revision);
          show();
        } catch (error) {
          if (error instanceof Refused) {
            pending.shift();
            show(error.message);
          } else {
            // Later changes were made on top of this one, so they go too.
            pending = [];
            show(OFFLINE);
          }
        }
      }
      sending = false;
    }

    return {
      game: null,
      photo: null,
      notice: null,
      epoch: 0,
      placeholder: null,
      load: async () => {},
      dispatch(action) {
        const { game } = get();
        if (!game) return null;
        if (!navigator.onLine) {
          set({ notice: OFFLINE });
          return null;
        }
        const result = apply(game, action);
        if (!result.ok) {
          set({ notice: result.reason });
          return null;
        }
        set({ game: result.state, notice: describe(result.events, game, result.state) });
        pending.push({ action, month: game.month });
        void send();
        return result.events;
      },
      async setPhoto(dataUrl) {
        const assetKey = `homestead-photo-${newSeed()}-${Date.now()}`;
        if (dataUrl) {
          // The photo goes first, so the shared game never points at a missing one.
          try {
            await room.writePhoto(assetKey, dataUrl);
          } catch {
            set({ notice: 'Couldn’t share that photo. Check your connection.' });
            return;
          }
          photoKey = assetKey;
          set({ photo: dataUrl });
        }
        get().dispatch({
          type: 'setPhoto',
          photo: dataUrl ? { assetKey, opacity: 0.9 } : null,
        });
      },
      // A shared homestead is not replaced by a new or a cloud game.
      newGame: async () => false,
      replace: async () => {},
      clearPlaceholder: () => {},
      dismissNotice: () => set({ notice: null }),
    };
  });

  return {
    store,
    /** Follows the shared copy; returns what stops. */
    start() {
      let queue = Promise.resolve();
      const stop = room.watch(
        (copy) => {
          const { id, name, ownerUid, memberEmails } = copy;
          on.info({ id, name, ownerUid, memberEmails });
          queue = queue.then(async () => {
            if (stopped || copy.revision <= revision) return;
            try {
              const game = await open(copy.data);
              if (copy.revision <= revision) return;
              confirm(game, copy.revision);
              show();
            } catch (error) {
              store.setState({ notice: (error as Error).message });
            }
          });
        },
        () => {
          if (!stopped) on.lost();
        },
      );
      return () => {
        stopped = true;
        stop();
      };
    },
  };
}
