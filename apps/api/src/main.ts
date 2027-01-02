import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'node:fs';
import { AppModule } from './app.module';
import { setUp } from './setup';

if (existsSync('.env')) process.loadEnvFile();

const app = await NestFactory.create<NestExpressApplication>(AppModule);
setUp(app);
// Only this computer can reach it unless HOST says otherwise.
await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1');
