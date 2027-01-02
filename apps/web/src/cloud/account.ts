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
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  runTransaction,
  serverTimestamp,
  setDoc,
  // The lite build: plain reads and writes, a fraction of the size.
} from 'firebase/firestore/lite';
import type { AccountService, Cloud, CloudSave } from './types';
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
      const found = await getDoc(game);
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
      const found = await getDoc(photo(key));
      return found.exists() ? (found.data().dataUrl as string) : null;
    },
    writePhoto: (key, dataUrl) => setDoc(photo(key), { dataUrl }),
    deletePhoto: (key) => deleteDoc(photo(key)),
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
};
