import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

export function createDb(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is not set. See apps/api/.env.example.');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
