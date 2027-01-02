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

export interface HomeInfo {
  id: string;
  name: string;
  ownerUid: string;
  /** In lower case. */
  memberEmails: string[];
}

export interface HomeCopy extends HomeInfo {
  data: string;
  revision: number;
}

/** One shared homestead. */
export interface Room {
  /** Calls with the latest copy now and after every change by anyone. */
  watch(next: (copy: HomeCopy) => void, failed: (error: unknown) => void): () => void;
  /**
   * Replaces the save with what `to` makes of the latest one, which may be called again if
   * someone else writes first. Whatever it throws cancels the change.
   */
  change(to: (current: HomeCopy) => Promise<string>): Promise<{ data: string; revision: number }>;
  /** Only the owner may. */
  setMembers(emails: string[]): Promise<void>;
  readPhoto(key: string): Promise<string | null>;
  writePhoto(key: string, dataUrl: string): Promise<void>;
}

/** The shared homesteads one person can reach. */
export interface Homes {
  list(): Promise<HomeInfo[]>;
  /** Returns the new homestead's id. */
  create(name: string, data: string): Promise<string>;
  room(id: string): Room;
}

export interface AccountService {
  /** Calls back now and on every change; null is signed out. Returns an unsubscribe. */
  watch(listener: (account: Account | null) => void): () => void;
  /** Must be called straight from a tap, or the browser blocks Google's window. */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  cloud(uid: string): Cloud;
  homes(account: Account): Homes;
}
