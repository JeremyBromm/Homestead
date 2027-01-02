export interface Account {
  uid: string;
  email: string;
}

export interface CloudSave {
  name: string;
  /** The save, packed: see pack.ts. */
  data: string;
  /** Goes up by one with every write. */
  revision: number;
}

/** One person's saved game in the cloud. */
export interface Cloud {
  read(): Promise<CloudSave | null>;
  /** Fails unless the cloud is still at revision `from` (0 for nothing saved yet). */
  write(save: Omit<CloudSave, 'revision'>, from: number): Promise<void>;
  readPhoto(key: string): Promise<string | null>;
  writePhoto(key: string, dataUrl: string): Promise<void>;
  deletePhoto(key: string): Promise<void>;
}

export interface AccountService {
  /** Calls back now and on every change; null is signed out. Returns an unsubscribe. */
  watch(listener: (account: Account | null) => void): () => void;
  /** Must be called straight from a tap, or the browser blocks Google's window. */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  cloud(uid: string): Cloud;
}
