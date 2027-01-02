import {
  applyAction,
  createGame,
  createRng,
  createSampleGame,
  findTemplate,
  loadGame,
  saveGame,
  type Action,
  type GameState,
  type SimEvent,
} from '@homestead/sim';
import { del, get, set } from 'idb-keyval';
import { createStore } from 'zustand/vanilla';
import { money, monthName, signedMoney, walletName } from './format';
import type { NewGameForm } from './NewGameDialog';

export const SAVE_KEY = 'homestead-save';
export const BACKUP_KEY = 'homestead-save-unreadable';

/** Where saves live. The app uses IndexedDB; tests use memory. */
export interface SaveStorage {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
}

export interface GameStore {
  game: GameState | null;
  /** The plot photo as a data URL, if there is one. */
  photo: string | null;
  /** A short message for the player. */
  notice: string | null;
  load(): Promise<void>;
  /** Returns what happened, or null if the action was refused. */
  dispatch(action: Action): SimEvent[] | null;
  setPhoto(dataUrl: string | null): Promise<void>;
  /** Counts games started, so the screen can start over with each. */
  epoch: number;
  /** Replaces the game, carrying the family over. False if it couldn't. */
  newGame(options: NewGameForm, photo: string | null): Promise<boolean>;
  dismissNotice(): void;
  /** The sample's save, while it stands in for a game this device didn't have. */
  placeholder: string | null;
  clearPlaceholder(): void;
  /** Takes a game saved elsewhere in place of this one. */
  replace(game: GameState, photo: string | null): Promise<void>;
}

export function describe(events: SimEvent[], before: GameState, after: GameState): string | null {
  const text = events.flatMap((e) => {
    if (e.type === 'monthClosed') {
      return [`${monthName(e.month)} closed: ${signedMoney(e.net)}.`];
    }
    if (e.type === 'itemPlaced') {
      const item = after.items.find((i) => i.id === e.itemId)!;
      return [`${findTemplate(after, item.templateId).name} placed for ${money(e.cost)}.`];
    }
    if (e.type === 'itemRemoved') {
      const item = before.items.find((i) => i.id === e.itemId)!;
      return [`${findTemplate(before, item.templateId).name} removed, ${money(e.refund)} back.`];
    }
    if (e.type === 'loanTaken') return [`${money(e.amount)} borrowed.`];
    if (e.type === 'walletClosed' && e.balance) {
      const into = after.wallets.find((w) => w.id === e.intoWalletId)!;
      return [`${money(e.balance)} moved to ${walletName(after, into)}.`];
    }
    if (e.type === 'loanPaidOff') return [`${e.name} paid in full!`];
    if (e.type === 'overdrawn') return [`Overdrawn by ${money(-e.balance)}.`];
    return [];
  });
  return text.length ? text.join(' ') : null;
}

export function createGameStore(storage: SaveStorage, newSeed: () => number) {
  let loading: Promise<void> | undefined;
  // Turned off if saves can't be read, so a good save is never overwritten by the sample.
  let canSave = true;

  return createStore<GameStore>()((setState, getState) => {
    const persist = (game: GameState) => {
      if (!canSave) return;
      storage.set(SAVE_KEY, saveGame(game)).catch(() => {
        setState({ notice: 'Couldn’t save on this device.' });
      });
    };

    const newAssetKey = () => `homestead-photo-${newSeed()}-${Date.now()}`;

    /** Stores a photo before any game points at it. */
    async function keepPhoto(key: string, dataUrl: string): Promise<boolean> {
      if (!canSave) return true;
      try {
        await storage.set(key, dataUrl);
        return true;
      } catch {
        setState({ notice: 'Couldn’t save that photo. The device may be full.' });
        return false;
      }
    }

    async function read() {
      let text: string | undefined;
      try {
        text = await storage.get(SAVE_KEY);
      } catch {
        canSave = false;
        const sample = createSampleGame(newSeed());
        setState({
          game: sample,
          placeholder: saveGame(sample),
          notice: 'Couldn’t open saved games, so nothing will be saved this time.',
        });
        return;
      }
      const loaded = text === undefined ? null : loadGame(text);
      if (loaded?.ok) {
        const key = loaded.state.plot.photo?.assetKey;
        // A photo that has gone missing only leaves the grass showing.
        const photo = key ? await storage.get(key).catch(() => undefined) : undefined;
        setState({ game: loaded.state, photo: photo ?? null });
        return;
      }
      if (loaded) {
        // Keep the unreadable save before the sample takes its place.
        await storage.set(BACKUP_KEY, text!).catch(() => {
          canSave = false;
        });
      }
      const game = createSampleGame(newSeed());
      setState({ game, placeholder: saveGame(game), notice: loaded ? loaded.reason : null });
      persist(game);
    }

    return {
      game: null,
      photo: null,
      notice: null,
      load: () => (loading ??= read()),
      dispatch(action) {
        const { game } = getState();
        if (!game) return null;
        const result = applyAction(game, action, createRng(game.rngState));
        if (!result.ok) {
          setState({ notice: result.reason });
          return null;
        }
        setState({ game: result.state, notice: describe(result.events, game, result.state) });
        persist(result.state);
        return result.events;
      },
      async setPhoto(dataUrl) {
        const old = getState().game?.plot.photo?.assetKey;
        const assetKey = newAssetKey();
        if (dataUrl && !(await keepPhoto(assetKey, dataUrl))) return;
        setState({ photo: dataUrl });
        getState().dispatch({
          type: 'setPhoto',
          photo: dataUrl ? { assetKey, opacity: 0.9 } : null,
        });
        if (old && canSave) await storage.del(old).catch(() => {});
      },
      epoch: 0,
      async newGame(options, photo) {
        const from = getState().game;
        if (!from) return false;
        const assetKey = newAssetKey();
        if (photo && !(await keepPhoto(assetKey, photo))) return false;
        const game = createGame({
          ...options,
          startYear: new Date().getFullYear() + 1,
          seed: newSeed(),
          from,
          ...(photo && { photo: { assetKey, opacity: 0.9 } }),
        });
        setState({ game, photo, notice: null, epoch: getState().epoch + 1 });
        persist(game);
        const old = from.plot.photo?.assetKey;
        if (old && canSave) await storage.del(old).catch(() => {});
        return true;
      },
      dismissNotice: () => setState({ notice: null }),
      placeholder: null,
      clearPlaceholder: () => setState({ placeholder: null }),
      async replace(game, photo) {
        const old = getState().game?.plot.photo?.assetKey;
        const assetKey = game.plot.photo?.assetKey;
        if (photo && assetKey && !(await keepPhoto(assetKey, photo))) return;
        setState({ game, photo, notice: null, epoch: getState().epoch + 1 });
        persist(game);
        if (old && old !== assetKey && canSave) await storage.del(old).catch(() => {});
      },
    };
  });
}

export const deviceStorage: SaveStorage = {
  get: (key) => get<string>(key),
  set: (key, value) => set(key, value),
  del: (key) => del(key),
};

export const gameStore = createGameStore(deviceStorage, () => Date.now() >>> 0);
