import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { GoogleVerifier } from './auth/google';
import { SessionGuard } from './auth/guard';
import { Sessions } from './auth/sessions';
import { createDb, DB } from './db/client';
import { GamesController } from './games/games.controller';
import { GamesService } from './games/games.service';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, AuthController, GamesController],
  providers: [
    { provide: DB, useFactory: () => createDb() },
    GoogleVerifier,
    Sessions,
    GamesService,
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule {}
