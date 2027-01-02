import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { AppModule } from '../src/app.module';
import { DB } from '../src/db/client';

let app: INestApplication;

beforeAll(async () => {
  // No database: the health check mustn't need one.
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB)
    .useValue({})
    .compile();
  app = module.createNestApplication();
  await app.listen(0, '127.0.0.1');
});

afterAll(() => app.close());

test('the health check answers', async () => {
  const response = await fetch(`${await app.getUrl()}/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', saveVersion: 1 });
});

test('everything else needs a signed-in user', async () => {
  const response = await fetch(`${await app.getUrl()}/auth/me`);
  expect(response.status).toBe(401);
});
