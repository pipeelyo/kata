import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthedRequest } from './current-user.decorator.js';
import { AuthCookies } from './cookies.js';
import type { JwtVerifier } from './jwt-verifier.js';
import { JWT_VERIFIER } from './jwt-verifier.js';
import { IS_PUBLIC } from './public.decorator.js';

/** Guard global: todo exige un access token válido salvo lo marcado con @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JWT_VERIFIER) private readonly verifier: JwtVerifier,
    @Inject(AuthCookies) private readonly cookies: AuthCookies,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) {
      return true;
    }
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = this.cookies.access(req);
    const user = token ? await this.verifier.verify(token) : null;
    if (!user) throw new UnauthorizedException();
    req.user = user;
    return true;
  }
}
