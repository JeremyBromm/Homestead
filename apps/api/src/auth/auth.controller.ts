import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { GoogleVerifier } from './google';
import { CurrentUser, Public } from './guard';
import { readToken, SESSION_COOKIE, SESSION_MS, Sessions, type SignedInUser } from './sessions';

// The game and the API share a site (localhost, or one domain), so Lax cookies are sent.
const cookie = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(GoogleVerifier) private readonly google: GoogleVerifier,
    @Inject(Sessions) private readonly sessions: Sessions,
  ) {}

  /** The client ID isn't a secret; the sign-in button needs it. */
  @Public()
  @Get('config')
  config() {
    return { googleClientId: this.google.clientId };
  }

  @Public()
  @Post('google')
  @HttpCode(200)
  async signIn(@Body() body: unknown, @Res({ passthrough: true }) response: Response) {
    const credential = (body as { credential?: unknown } | undefined)?.credential;
    if (typeof credential !== 'string') throw new BadRequestException('Missing credential.');
    const { token, user } = await this.sessions.start(await this.google.verify(credential));
    response.cookie(SESSION_COOKIE, token, { ...cookie(), maxAge: SESSION_MS });
    return { email: user.email };
  }

  @Get('me')
  me(@CurrentUser() user: SignedInUser) {
    return { email: user.email };
  }

  /** Deletes the account and everything stored for it. */
  @Delete('account')
  @HttpCode(204)
  async deleteAccount(
    @CurrentUser() user: SignedInUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.sessions.deleteAccount(user.id);
    response.clearCookie(SESSION_COOKIE, cookie());
  }

  @Public()
  @Post('sign-out')
  @HttpCode(204)
  async signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = readToken(request.headers.cookie);
    if (token) await this.sessions.end(token);
    response.clearCookie(SESSION_COOKIE, cookie());
  }
}
