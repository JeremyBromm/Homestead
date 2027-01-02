import {
  createParamDecorator,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { readToken, Sessions, type SignedInUser } from './sessions';

const PUBLIC = 'public';

/** Marks a route that works without signing in. Everything else needs a session. */
export const Public = () => SetMetadata(PUBLIC, true);

type SignedInRequest = Request & { user?: SignedInUser };

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<SignedInRequest>().user,
);

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Sessions) private readonly sessions: Sessions,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<SignedInRequest>();
    const token = readToken(request.headers.cookie);
    const user = token ? await this.sessions.find(token) : null;
    if (!user) throw new UnauthorizedException('Please sign in.');
    request.user = user;
    return true;
  }
}
