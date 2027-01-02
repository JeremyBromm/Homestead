import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { loadGame } from '@homestead/sim';
import { DB, type Db } from '../db/client';

/** Plenty for a family, and a limit on what one account can store. */
export const MAX_GAMES = 20;

const summary = { id: true, name: true, revision: true, updatedAt: true } as const;
const missing = () => new NotFoundException('That saved game no longer exists.');

function checkName(name: unknown): string {
  const text = typeof name === 'string' ? name.trim() : '';
  if (!text || text.length > 80)
    throw new BadRequestException('A name of 1 to 80 letters is needed.');
  return text;
}

/** Only stores what the game can open again. The text is kept exactly as sent. */
function checkData(data: unknown): string {
  if (typeof data !== 'string') throw new BadRequestException('Missing save data.');
  const loaded = loadGame(data);
  if (!loaded.ok) throw new BadRequestException(loaded.reason);
  return data;
}

type Body = { name?: unknown; data?: unknown; revision?: unknown } | undefined;

/** Every query includes the user, so nobody can reach another person's games. */
@Injectable()
export class GamesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  list(userId: string) {
    return this.db.savedGame.findMany({
      where: { userId },
      select: summary,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async load(userId: string, id: string) {
    const game = await this.db.savedGame.findFirst({
      where: { id, userId },
      select: { ...summary, data: true },
    });
    if (!game) throw missing();
    return game;
  }

  async create(userId: string, body: Body) {
    const name = checkName(body?.name);
    const data = checkData(body?.data);
    if ((await this.db.savedGame.count({ where: { userId } })) >= MAX_GAMES) {
      throw new ConflictException(`You can keep ${MAX_GAMES} saved games. Delete one first.`);
    }
    return this.db.savedGame.create({ data: { userId, name, data }, select: summary });
  }

  /** Replaces a save, but only if the caller has seen the latest copy of it. */
  async replace(userId: string, id: string, body: Body) {
    const revision = body?.revision;
    if (!Number.isInteger(revision)) throw new BadRequestException('Missing revision.');
    const data = checkData(body?.data);
    const name = body?.name === undefined ? undefined : checkName(body.name);

    // Checking the revision and writing in one statement means two uploads can't both win.
    const [saved] = await this.db.savedGame.updateManyAndReturn({
      where: { id, userId, revision: revision as number },
      data: { data, name, revision: { increment: 1 } },
      select: summary,
    });
    if (saved) return saved;

    const current = await this.db.savedGame.findFirst({ where: { id, userId }, select: summary });
    if (!current) throw missing();
    throw new ConflictException({
      message: 'This game was saved somewhere else since you last opened it.',
      current,
    });
  }

  async remove(userId: string, id: string) {
    const { count } = await this.db.savedGame.deleteMany({ where: { id, userId } });
    if (!count) throw missing();
  }
}
