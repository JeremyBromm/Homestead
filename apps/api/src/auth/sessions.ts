import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { DB, type Db } from '../db/client';
import type { GoogleAccount } from './google';

export const SESSION_COOKIE = 'homestead_session';
export const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export interface SignedInUser {
  id: string;
  email: string;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export function readToken(cookieHeader: string | undefined): string | null {
  for (const part of cookieHeader?.split(';') ?? []) {
    const [name, value] = part.trim().split('=');
    if (name === SESSION_COOKIE && value) return value;
  }
  return null;
}

@Injectable()
export class Sessions {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Finds or creates the user and starts a session, returning its token. */
  async start({ googleId, email }: GoogleAccount) {
    const user = await this.db.user.upsert({
      where: { googleId },
      create: { googleId, email },
      update: { email },
    });
    await this.db.session.deleteMany({
      where: { userId: user.id, expiresAt: { lte: new Date() } },
    });
    const token = randomBytes(32).toString('base64url');
    await this.db.session.create({
      data: {
        tokenHash: hash(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + SESSION_MS),
      },
    });
    return { token, user: { id: user.id, email: user.email } };
  }

  async find(token: string): Promise<SignedInUser | null> {
    const session = await this.db.session.findUnique({
      where: { tokenHash: hash(token) },
      include: { user: true },
    });
    if (!session || session.expiresAt.getTime() <= Date.now()) return null;
    return { id: session.user.id, email: session.user.email };
  }

  /** Removes the user, and with them their sessions and saved games. */
  async deleteAccount(userId: string): Promise<void> {
    await this.db.user.delete({ where: { id: userId } });
  }

  async end(token: string): Promise<void> {
    await this.db.session.deleteMany({ where: { tokenHash: hash(token) } });
  }
}
