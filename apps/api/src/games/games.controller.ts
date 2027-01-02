import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../auth/guard';
import type { SignedInUser } from '../auth/sessions';
import { GamesService } from './games.service';

@Controller('games')
export class GamesController {
  constructor(@Inject(GamesService) private readonly games: GamesService) {}

  @Get()
  list(@CurrentUser() user: SignedInUser) {
    return this.games.list(user.id);
  }

  @Get(':id')
  load(@CurrentUser() user: SignedInUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.load(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: SignedInUser, @Body() body: object) {
    return this.games.create(user.id, body);
  }

  @Put(':id')
  replace(
    @CurrentUser() user: SignedInUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: object,
  ) {
    return this.games.replace(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: SignedInUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.remove(user.id, id);
  }
}
