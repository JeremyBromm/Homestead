import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { GoogleVerifier } from './auth/google';
import { SessionGuard } from './auth/guard';
import { Sessions } from './auth/sessions';
import { createDb, DB } from './db/client';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, AuthController],
  providers: [
    { provide: DB, useFactory: () => createDb() },
    GoogleVerifier,
    Sessions,
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule {}
