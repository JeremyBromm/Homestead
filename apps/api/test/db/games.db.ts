import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createSampleGame, saveGame } from '@homestead/sim';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { AppModule } from '../../src/app.module';
import { GoogleVerifier } from '../../src/auth/google';
import { DB, type Db } from '../../src/db/client';
import { MAX_GAMES } from '../../src/games/games.service';
import { setUp } from '../../src/setup';

// The fake credential is the Google ID, so each test can be a new person.
const prefix = `test-${randomUUID()}`;
const fakeGoogle = {
  clientId: 'test-client',
  verify: async (credential: string) => ({ googleId: credential, email: 'test@example.com' }),
};

let app: NestExpressApplication;
let db: Db;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GoogleVerifier)
    .useValue(fakeGoogle)
    .compile();
  app = module.createNestApplication<NestExpressApplication>();
  setUp(app);
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
  db = app.get<Db>(DB);
});

afterAll(async () => {
  await db.user.deleteMany({ where: { googleId: { startsWith: prefix } } });
  await db.$disconnect();
  await app.close();
});

const data = saveGame(createSampleGame(1));

/** One signed-in device. */
async function signIn(person = randomUUID()) {
  const response = await fetch(`${url}/auth/google`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ credential: `${prefix}-${person}` }),
  });
  const cookie = response.headers.get('set-cookie')!.split(';')[0]!;
  return async (method: string, path: string, body?: object) => {
    const answer = await fetch(url + path, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const text = await answer.text();
    return { status: answer.status, body: text ? JSON.parse(text) : null };
  };
}

test('a game can be uploaded, listed, loaded, replaced and deleted', async () => {
  const call = await signIn();
  const created = await call('POST', '/games', { name: 'Home place', data });
  expect(created.status).toBe(201);
  const path = `/games/${created.body.id}`;

  expect((await call('GET', '/games')).body).toEqual([created.body]);
  expect((await call('GET', path)).body.data).toBe(data);

  const replaced = await call('PUT', path, { data, revision: 1, name: 'North field' });
  expect(replaced.body).toMatchObject({ name: 'North field', revision: 2 });

  expect((await call('DELETE', path)).status).toBe(204);
  expect((await call('GET', path)).status).toBe(404);
});

test('an older copy cannot replace a newer one', async () => {
  const person = randomUUID();
  const phone = await signIn(person);
  const laptop = await signIn(person);
  const { body } = await phone('POST', '/games', { name: 'Home place', data });
  const path = `/games/${body.id}`;

  const newer = saveGame(createSampleGame(2));
  expect((await laptop('PUT', path, { data: newer, revision: 1 })).status).toBe(200);
  const stale = await phone('PUT', path, { data, revision: 1 });
  expect(stale.status).toBe(409);
  expect(stale.body.current.revision).toBe(2);
  expect((await phone('GET', path)).body.data).toBe(newer);
});

test('nobody else can see, change or delete a game', async () => {
  const owner = await signIn();
  const other = await signIn();
  const { body } = await owner('POST', '/games', { name: 'Home place', data });
  const path = `/games/${body.id}`;

  expect((await other('GET', '/games')).body).toEqual([]);
  expect((await other('GET', path)).status).toBe(404);
  expect((await other('PUT', path, { data, revision: 1 })).status).toBe(404);
  expect((await other('DELETE', path)).status).toBe(404);
  expect((await owner('GET', path)).status).toBe(200);
});

test('only a save the game can open is stored', async () => {
  const call = await signIn();
  expect((await call('POST', '/games', { name: 'Bad', data: '{"version":1}' })).status).toBe(400);
  expect((await call('POST', '/games', { name: ' ', data })).status).toBe(400);
  expect((await call('GET', '/games/not-an-id')).status).toBe(400);
  expect((await call('GET', '/games')).body).toEqual([]);
});

test('a save over 100 KB is accepted', async () => {
  const call = await signIn();
  // Spaces after the JSON make it large without changing the game.
  const large = data + ' '.repeat(300_000);
  expect((await call('POST', '/games', { name: 'Big', data: large })).status).toBe(201);
});

test('the number of games is limited', async () => {
  const call = await signIn();
  for (let i = 0; i < MAX_GAMES; i++) await call('POST', '/games', { name: `Game ${i}`, data });
  expect((await call('POST', '/games', { name: 'One more', data })).status).toBe(409);
});

test('deleting an account removes its games and sessions', async () => {
  const person = randomUUID();
  const call = await signIn(person);
  await call('POST', '/games', { name: 'Home place', data });
  const googleId = `${prefix}-${person}`;

  expect((await call('DELETE', '/auth/account')).status).toBe(204);
  expect((await call('GET', '/games')).status).toBe(401);
  expect(await db.user.count({ where: { googleId } })).toBe(0);
  expect(await db.savedGame.count({ where: { user: { googleId } } })).toBe(0);
});
