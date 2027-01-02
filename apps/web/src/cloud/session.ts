// Sign-in and cloud saving. Firebase is downloaded only when `connect` is first called.
import { createStore } from 'zustand/vanilla';
import type { SaveStorage, createGameStore } from '../store';
import { createSync, type SyncState } from './sync';
import type { Account, AccountService } from './types';

/** Set while signed in, so that saving resumes when the game is next opened. */
export const SIGNED_IN = 'homestead-signed-in';

const SAVE_AFTER_MS = 3000;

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

  return createStore<Session>()((set) => {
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
              if (account) {
                localStorage.setItem(SIGNED_IN, '1');
                startSync(account.uid);
              } else {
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
    };
  });
}

export type SessionStore = ReturnType<typeof createSession>;
