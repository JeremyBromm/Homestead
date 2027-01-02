export interface Account {
  email: string;
}

export interface AccountService {
  /** Calls back now and on every change; null is signed out. Returns an unsubscribe. */
  watch(listener: (account: Account | null) => void): () => void;
  /** Must be called straight from a tap, or the browser blocks Google's window. */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}
