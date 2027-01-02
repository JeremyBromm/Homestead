import { SAVE_VERSION } from '@homestead/sim';
import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/guard';

@Public()
@Controller('health')
export class HealthController {
  @Get()
  health() {
    // The save version shows which game rules this server was built with.
    return { status: 'ok', saveVersion: SAVE_VERSION };
  }
}
