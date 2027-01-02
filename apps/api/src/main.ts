import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
// Only this computer can reach it unless HOST says otherwise.
await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1');
