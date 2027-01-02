import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-homestead',
    firestore: {
      rules: readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8'),
    },
  });
});
const FAMILY = ['dad', 'kid', 'mum'];

beforeEach(async () => {
  await env.clearFirestore();
  // The family list, which only the console can write.
  await env.withSecurityRulesDisabled(async (admin) => {
    for (const name of FAMILY) {
      await setDoc(doc(admin.firestore(), `family/${name}@example.com`), {});
    }
  });
});
afterAll(() => env.cleanup());

/** The database as one signed-in person sees it. */
const as = (uid: string, email = `${uid}@example.com`, verified = true) =>
  env.authenticatedContext(uid, { email, email_verified: verified }).firestore();

const game = (revision = 1) => ({
  name: 'Home place',
  data: '{}',
  revision,
  updatedAt: serverTimestamp(),
});
const home = () => ({
  ...game(),
  ownerUid: 'dad',
  memberEmails: ['dad@example.com', 'kid@example.com'],
});
const makeHome = () => assertSucceeds(setDoc(doc(as('dad'), 'homesteads/h'), home()));

test('a person can keep their own saves, and nobody else can reach them', async () => {
  const path = 'users/dad/games/g';
  await assertSucceeds(setDoc(doc(as('dad'), path), game()));
  await assertSucceeds(getDoc(doc(as('dad'), path)));
  await assertFails(getDoc(doc(as('stranger'), path)));
  await assertFails(setDoc(doc(as('stranger'), path), game(2)));
  await assertFails(deleteDoc(doc(as('stranger'), path)));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)));
});

test('only family can use the cloud, and nobody can change who that is', async () => {
  const stranger = as('stranger');
  await assertFails(setDoc(doc(stranger, 'users/stranger/games/g'), game()));
  await assertFails(setDoc(doc(stranger, 'users/stranger/photos/p'), { dataUrl: 'x' }));
  await assertFails(setDoc(doc(stranger, 'family/stranger@example.com'), {}));
  await assertFails(getDoc(doc(as('dad'), 'family/dad@example.com')));
  // Capitals in the account's address still match the list.
  await assertSucceeds(setDoc(doc(as('dad', 'Dad@Example.com'), 'users/dad/games/g'), game()));
});

test('an older copy cannot replace a newer one', async () => {
  const ref = doc(as('dad'), 'users/dad/games/g');
  await assertSucceeds(setDoc(ref, game()));
  await assertSucceeds(setDoc(ref, game(2)));
  await assertFails(setDoc(ref, game(2)));
});

test('a save must have the expected shape and size', async () => {
  const ref = doc(as('dad'), 'users/dad/games/g');
  await assertFails(setDoc(ref, { ...game(), extra: true }));
  await assertFails(setDoc(ref, { ...game(), name: '' }));
  await assertFails(setDoc(ref, { ...game(), data: 'x'.repeat(900_001) }));
});

test('invited family can play a shared homestead, and outsiders cannot', async () => {
  await makeHome();
  const kid = as('kid');
  await assertSucceeds(getDoc(doc(kid, 'homesteads/h')));
  await assertSucceeds(
    updateDoc(doc(kid, 'homesteads/h'), {
      data: '{"a":1}',
      revision: 2,
      updatedAt: serverTimestamp(),
    }),
  );
  await assertSucceeds(
    getDocs(
      query(
        collection(kid, 'homesteads'),
        where('memberEmails', 'array-contains', 'kid@example.com'),
      ),
    ),
  );
  await assertFails(getDoc(doc(as('stranger'), 'homesteads/h')));
  await assertFails(
    updateDoc(doc(as('stranger'), 'homesteads/h'), { revision: 3, updatedAt: serverTimestamp() }),
  );
  // An invited address nobody has proved is theirs is refused.
  await assertFails(getDoc(doc(as('faker', 'kid@example.com', false), 'homesteads/h')));
});

test('only the owner can invite, rename or delete', async () => {
  await makeHome();
  const kid = doc(as('kid'), 'homesteads/h');
  const next = { revision: 2, updatedAt: serverTimestamp() };
  await assertFails(updateDoc(kid, { ...next, memberEmails: ['kid@example.com'] }));
  await assertFails(updateDoc(kid, { ...next, ownerUid: 'kid' }));
  await assertFails(updateDoc(kid, { ...next, name: 'Mine' }));
  await assertFails(deleteDoc(kid));

  const dad = doc(as('dad'), 'homesteads/h');
  await assertSucceeds(
    updateDoc(dad, { ...next, memberEmails: ['dad@example.com', 'mum@example.com'] }),
  );
  await assertFails(getDoc(kid));
  await assertSucceeds(deleteDoc(dad));
});

test('nobody can create a homestead in someone else’s name', async () => {
  await assertFails(setDoc(doc(as('stranger'), 'homesteads/h'), home()));
});

test('homestead photos are only for its family', async () => {
  await makeHome();
  const path = 'homesteads/h/photos/p';
  await assertSucceeds(setDoc(doc(as('kid'), path), { dataUrl: 'data:image/jpeg;base64,AA' }));
  await assertSucceeds(getDoc(doc(as('dad'), path)));
  await assertFails(getDoc(doc(as('stranger'), path)));
  await assertFails(setDoc(doc(as('stranger'), path), { dataUrl: 'x' }));
});
