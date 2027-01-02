import 'reflect-metadata';
import { UnauthorizedException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { AppModule } from '../../src/app.module';
import { GoogleVerifier } from '../../src/auth/google';
import { DB, type Db } from '../../src/db/client';
import { setUp } from '../../src/setup';

const googleId = `test-${randomUUID()}`;
const fakeGoogle = {
  clientId: 'test-client',
  async verify(credential: string) {
    if (credential !== 'good') throw new UnauthorizedException();
    return { googleId, email: 'test@example.com' };
  },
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
  await db.user.deleteMany({ where: { googleId } });
  await db.$disconnect();
  await app.close();
});

const signIn = (credential: string, origin = 'http://localhost:5173') =>
  fetch(`${url}/auth/google`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ credential }),
  });
const me = (cookie: string) => fetch(`${url}/auth/me`, { headers: { cookie } });
const cookieFrom = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!;

test('signing in gives a session that signing out ends', async () => {
  const response = await signIn('good');
  expect(response.status).toBe(200);
  expect(response.headers.get('set-cookie')).toMatch(/HttpOnly/i);
  const cookie = cookieFrom(response);
  expect(await (await me(cookie)).json()).toEqual({ email: 'test@example.com' });

  const out = await fetch(`${url}/auth/sign-out`, { method: 'POST', headers: { cookie } });
  expect(out.status).toBe(204);
  expect((await me(cookie)).status).toBe(401);
});

test('signing in again is the same user', async () => {
  await signIn('good');
  await signIn('good');
  expect(await db.user.count({ where: { googleId } })).toBe(1);
});

test('an expired session is refused', async () => {
  const cookie = cookieFrom(await signIn('good'));
  await db.session.updateMany({ where: { user: { googleId } }, data: { expiresAt: new Date(0) } });
  expect((await me(cookie)).status).toBe(401);
});

test('a bad credential and a made-up session are refused', async () => {
  expect((await signIn('bad')).status).toBe(401);
  expect((await me('homestead_session=made-up')).status).toBe(401);
});

test('another website cannot sign someone in', async () => {
  const response = await signIn('good', 'https://example.com');
  expect(response.status).toBe(403);
  expect(response.headers.get('set-cookie')).toBeNull();
});
