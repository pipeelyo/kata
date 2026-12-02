import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthCookies } from './cookies.js';
import { CsrfService } from './csrf.service.js';
import { SKIP_CSRF } from './skip-csrf.decorator.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CsrfService) private readonly csrf: CsrfService,
    @Inject(AuthCookies) private readonly cookies: AuthCookies,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;
    if (this.reflector.getAllAndOverride<boolean>(SKIP_CSRF, [ctx.getHandler(), ctx.getClass()])) {
      return true;
    }
    const header = req.headers['x-csrf-token'];
    if (
      !this.csrf.verify(this.cookies.csrf(req), typeof header === 'string' ? header : undefined)
    ) {
      throw new ForbiddenException('Token CSRF inválido');
    }
    return true;
  }
}
