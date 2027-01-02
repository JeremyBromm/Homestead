// The only part of the app that talks to Firebase sign-in. Import it lazily: see AccountSection.
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  onSnapshot,
  query,
  where,
  getDocFromServer,
  getFirestore,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { Account, AccountService, Cloud, CloudSave, HomeCopy, Homes, Room } from './types';
import { firebaseConfig } from './config';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const google = new GoogleAuthProvider();
// Family devices are often shared, so always ask which account.
google.setCustomParameters({ prompt: 'select_account' });

function cloud(uid: string): Cloud {
  const game = doc(db, 'users', uid, 'games', 'main');
  const photo = (key: string) => doc(db, 'users', uid, 'photos', key);
  return {
    async read() {
      const found = await getDocFromServer(game);
      return found.exists() ? (found.data() as CloudSave) : null;
    },
    write: (save, from) =>
      runTransaction(db, async (t) => {
        const found = await t.get(game);
        if ((found.exists() ? (found.data() as CloudSave).revision : 0) !== from) {
          throw Object.assign(new Error('The cloud copy changed.'), { code: 'stale' });
        }
        t.set(game, { ...save, revision: from + 1, updatedAt: serverTimestamp() });
      }),
    async readPhoto(key) {
      const found = await getDocFromServer(photo(key));
      return found.exists() ? (found.data().dataUrl as string) : null;
    },
    writePhoto: (key, dataUrl) => setDoc(photo(key), { dataUrl }),
    deletePhoto: (key) => deleteDoc(photo(key)),
  };
}

function room(id: string): Room {
  const home = doc(db, 'homesteads', id);
  const photo = (key: string) => doc(db, 'homesteads', id, 'photos', key);

  /** Writes what `to` makes of the latest copy, as the next revision. */
  async function revise(to: (current: HomeCopy) => Promise<Partial<HomeCopy>>) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await runTransaction(db, async (t) => {
          const found = await t.get(home);
          if (!found.exists()) throw Object.assign(new Error('Gone.'), { code: 'not-found' });
          const current = { ...(found.data() as HomeCopy), id };
          const next = { ...(await to(current)), revision: current.revision + 1 };
          t.update(home, { ...next, updatedAt: serverTimestamp() });
          return { ...current, ...next };
        });
      } catch (error) {
        // When two write at once, the rules can turn the later one away before Firestore
        // notices the clash and retries it, so read again.
        if ((error as { code?: string }).code !== 'permission-denied' || attempt >= 3) throw error;
      }
    }
  }

  return {
    watch: (next, failed) =>
      onSnapshot(
        home,
        (found) => {
          if (found.exists()) next({ ...(found.data() as HomeCopy), id });
          else if (!found.metadata.fromCache) failed({ code: 'not-found' });
        },
        failed,
      ),
    change: (to) => revise(async (current) => ({ data: await to(current) })),
    setMembers: async (memberEmails) => void (await revise(async () => ({ memberEmails }))),
    async readPhoto(key) {
      const found = await getDocFromServer(photo(key));
      return found.exists() ? (found.data().dataUrl as string) : null;
    },
    writePhoto: (key, dataUrl) => setDoc(photo(key), { dataUrl }),
  };
}

function homes({ uid, email }: Account): Homes {
  const all = collection(db, 'homesteads');
  const me = email.toLowerCase();
  return {
    async list() {
      const found = await getDocsFromServer(
        query(all, where('memberEmails', 'array-contains', me)),
      );
      return found.docs.map((d) => {
        const { name, ownerUid, memberEmails } = d.data() as HomeCopy;
        return { id: d.id, name, ownerUid, memberEmails };
      });
    },
    async create(name, data) {
      const made = await addDoc(all, {
        name,
        data,
        revision: 1,
        updatedAt: serverTimestamp(),
        ownerUid: uid,
        memberEmails: [me],
      });
      return made.id;
    },
    room,
  };
}

export const account: AccountService = {
  watch: (listener) =>
    onAuthStateChanged(auth, (user) =>
      listener(user && { uid: user.uid, email: user.email ?? '' }),
    ),
  signIn: async () => void (await signInWithPopup(auth, google)),
  signOut: () => signOut(auth),
  cloud,
  homes,
};
