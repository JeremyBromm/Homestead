// The only part of the app that talks to Firebase sign-in. Import it lazily: see AccountSection.
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import type { AccountService } from './types';
import { firebaseConfig } from './config';

const auth = getAuth(initializeApp(firebaseConfig));
const google = new GoogleAuthProvider();
// Family devices are often shared, so always ask which account.
google.setCustomParameters({ prompt: 'select_account' });

export const account: AccountService = {
  watch: (listener) =>
    onAuthStateChanged(auth, (user) => listener(user && { email: user.email ?? '' })),
  signIn: async () => void (await signInWithPopup(auth, google)),
  signOut: () => signOut(auth),
};
