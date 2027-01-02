import { createSampleGame, loadGame, saveGame } from '@homestead/sim';
import { randomUUID } from 'node:crypto';
import { afterAll, expect, test } from 'vitest';
import { createDb } from '../../src/db/client';

const db = createDb();
const googleId = `test-${randomUUID()}`;

afterAll(async () => {
  await db.user.deleteMany({ where: { googleId } });
  await db.$disconnect();
});

test('a save comes back as the same game, and goes when its user does', async () => {
  const game = createSampleGame(1);
  const user = await db.user.create({
    data: {
      googleId,
      email: 'test@example.com',
      games: { create: { name: 'Home place', data: saveGame(game) } },
    },
  });

  const stored = await db.savedGame.findFirstOrThrow({ where: { userId: user.id } });
  expect(stored.revision).toBe(1);
  expect(loadGame(stored.data)).toEqual({ ok: true, state: game });

  await db.user.delete({ where: { id: user.id } });
  expect(await db.savedGame.count({ where: { userId: user.id } })).toBe(0);
});
