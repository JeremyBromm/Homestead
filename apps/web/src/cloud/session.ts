// Sign-in and cloud saving. Firebase is downloaded only when `connect` is first called.
import { createStore } from 'zustand/vanilla';
import { saveGame } from '@homestead/sim';
import type { SaveStorage, createGameStore } from '../store';
import { pack } from './pack';
import { createSharedStore } from './sharedStore';
import { createSync, type SyncState } from './sync';
import type { Account, AccountService, HomeInfo, Homes } from './types';

/** Set while signed in, so that saving resumes when the game is next opened. */
export const SIGNED_IN = 'homestead-signed-in';

/** The shared homestead to go back to when the game is next opened. */
export const SHARED = 'homestead-shared';

const SAVE_AFTER_MS = 3000;
export const MAX_MEMBERS = 20;

/** The shared homestead being played. `info` is undefined until it has arrived. */
export interface OpenHome {
  id: string;
  info?: HomeInfo;
  store: ReturnType<typeof createGameStore>;
}

export interface Session {
  ready: boolean;
  /** Undefined until Firebase has said whether someone is signed in. */
  account: Account | null | undefined;
  sync: SyncState;
  problem: string;
  busy: boolean;
  /** Starts once; returns what stops watching. */
  connect(): void;
  /** Must be called straight from a tap, and only once ready. */
  signIn(): void;
  signOut(): void;
  choose(which: 'cloud' | 'device'): void;
  /** The shared homesteads this person can open; null until they have been listed. */
  homes: HomeInfo[] | null;
  /** The one being played, in place of this device's own game. */
  open: OpenHome | null;
  openHome(id: string): void;
  /** Goes back to this device's own game. */
  leaveHome(): void;
  /** Makes a shared copy of this device's game and opens it. */
  share(): void;
  invite(email: string): void;
  uninvite(email: string): void;
}

/** Why signing in failed, or nothing if the player just closed the window. */
function problemText(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in window. Allow pop-ups and try again.';
  }
  return 'Couldn’t sign in. Check your connection and try again.';
}

const loadAccount = () => import('./account').then((m) => m.account);

export function createSession(
  store: ReturnType<typeof createGameStore>,
  storage: SaveStorage,
  load: () => Promise<AccountService> = loadAccount,
  delay = SAVE_AFTER_MS,
) {
  let service: AccountService | null = null;
  let connecting = false;
  let sync: ReturnType<typeof createSync> | null = null;
  let stopSync = () => {};

  let homes: Homes | null = null;
  let stopHome = () => {};

  return createStore<Session>()((set, get) => {
    const newSeed = () => Date.now() >>> 0;

    function closeHome() {
      stopHome();
      stopHome = () => {};
      set({ open: null });
    }

    function lostHome(message: string) {
      closeHome();
      localStorage.removeItem(SHARED);
      set({ problem: message });
      listHomes();
    }

    function listHomes() {
      homes?.list().then(
        (found) => set({ homes: found }),
        // Not on the family list, or offline; saving says which.
        () => set({ homes: null }),
      );
    }

    function openHome(id: string) {
      closeHome();
      const room = homes!.room(id);
      const shared = createSharedStore(room, newSeed, {
        info: (info) => {
          if (get().open?.id === id) set({ open: { id, info, store: shared.store } });
        },
        lost: () => lostHome('That shared homestead is no longer open to you.'),
      });
      localStorage.setItem(SHARED, id);
      set({ open: { id, store: shared.store }, problem: '' });
      stopHome = shared.start();
    }

    async function share() {
      const { game, photo } = store.getState();
      const id = await homes!.create(
        game!.name.slice(0, 80) || 'Homestead',
        await pack(saveGame(game!)),
      );
      const key = game!.plot.photo?.assetKey;
      if (key && photo)
        await homes!
          .room(id)
          .writePhoto(key, photo)
          .catch(() => {});
      openHome(id);
      listHomes();
    }

    function setMembers(change: (emails: string[]) => string[]) {
      const { open } = get();
      if (!open?.info) return;
      set({ busy: true, problem: '' });
      homes!
        .room(open.id)
        .setMembers(change(open.info.memberEmails))
        .then(
          () => set({ busy: false }),
          () => set({ busy: false, problem: 'Couldn’t change who is invited. Try again.' }),
        );
    }
    function startSync(uid: string) {
      const current = createSync({
        store,
        storage,
        cloud: service!.cloud(uid),
        uid,
        report: (state) => set({ sync: state }),
      });
      sync = current;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const soon = () => {
        clearTimeout(timer);
        timer = setTimeout(() => void current.sync(), delay);
      };
      const now = () => {
        clearTimeout(timer);
        void current.sync();
      };
      const unsubscribe = store.subscribe((s, before) => {
        if (s.game === before.game) return;
        // The first game to load is compared at once; changes wait for a pause.
        if (before.game) soon();
        else now();
      });
      window.addEventListener('online', now);
      // Leaving saves at once; coming back picks up what another device saved.
      document.addEventListener('visibilitychange', now);
      stopSync = () => {
        clearTimeout(timer);
        unsubscribe();
        window.removeEventListener('online', now);
        document.removeEventListener('visibilitychange', now);
        current.stop();
        sync = null;
        stopSync = () => {};
        set({ sync: { status: 'off' } });
      };
      now();
    }

    function run(action: Promise<void>) {
      set({ busy: true, problem: '' });
      action.then(
        () => set({ busy: false }),
        (error: unknown) => set({ busy: false, problem: problemText(error) }),
      );
    }

    return {
      ready: false,
      account: undefined,
      sync: { status: 'off' },
      problem: '',
      busy: false,
      connect() {
        if (connecting) return;
        connecting = true;
        set({ problem: '' });
        load().then(
          (loaded) => {
            service = loaded;
            set({ ready: true });
            let uid: string | undefined;
            loaded.watch((account) => {
              set({ account });
              if (account?.uid === uid) return;
              uid = account?.uid;
              stopSync();
              closeHome();
              set({ homes: null });
              if (account) {
                localStorage.setItem(SIGNED_IN, '1');
                startSync(account.uid);
                homes = loaded.homes(account);
                listHomes();
                const last = localStorage.getItem(SHARED);
                if (last) openHome(last);
              } else {
                homes = null;
                localStorage.removeItem(SIGNED_IN);
              }
            });
          },
          () => {
            connecting = false;
            set({ problem: 'Couldn’t reach sign-in. Check your connection.' });
          },
        );
      },
      signIn: () => run(service!.signIn()),
      signOut: () => run(service!.signOut()),
      choose: (which) => void sync?.choose(which),
      homes: null,
      open: null,
      openHome,
      leaveHome() {
        localStorage.removeItem(SHARED);
        closeHome();
        listHomes();
      },
      share() {
        set({ busy: true, problem: '' });
        share().then(
          () => set({ busy: false }),
          () => set({ busy: false, problem: 'Couldn’t share the homestead. Try again.' }),
        );
      },
      invite(email) {
        const added = email.trim().toLowerCase();
        setMembers((emails) =>
          emails.includes(added) ? emails : [...emails, added].slice(0, MAX_MEMBERS),
        );
      },
      uninvite: (email) => setMembers((emails) => emails.filter((e) => e !== email)),
    };
  });
}

export type SessionStore = ReturnType<typeof createSession>;
