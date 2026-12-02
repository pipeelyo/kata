import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import type { Env } from '../config/env.js';
import type { Session } from './auth.types.js';

const REFRESH_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

/**
 * Cookies de sesión: httpOnly (el JS del front nunca ve los tokens), Secure y SameSite.
 * Con Secure se usa el prefijo __Host-: el navegador no deja que un subdominio las pise.
 */
@Injectable()
export class AuthCookies {
  readonly names: { access: string; refresh: string; csrf: string };
  private readonly base: CookieOptions;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    const secure = config.get('COOKIE_SECURE', { infer: true });
    const p = secure ? '__Host-' : '';
    this.names = { access: `${p}kata_at`, refresh: `${p}kata_rt`, csrf: `${p}kata_csrf` };
    this.base = {
      httpOnly: true,
      secure,
      sameSite: config.get('COOKIE_SAMESITE', { infer: true }),
      path: '/',
    };
  }

  setSession(res: Response, s: Session): void {
    res.cookie(this.names.access, s.accessToken, { ...this.base, maxAge: s.expiresIn * 1000 });
    res.cookie(this.names.refresh, s.refreshToken, { ...this.base, maxAge: REFRESH_MAX_AGE_MS });
  }

  clearSession(res: Response): void {
    res.clearCookie(this.names.access, this.base);
    res.clearCookie(this.names.refresh, this.base);
  }

  setCsrf(res: Response, token: string): void {
    res.cookie(this.names.csrf, token, { ...this.base, maxAge: REFRESH_MAX_AGE_MS });
  }

  access(req: Request): string | undefined {
    return str(req.cookies?.[this.names.access]);
  }
  refresh(req: Request): string | undefined {
    return str(req.cookies?.[this.names.refresh]);
  }
  csrf(req: Request): string | undefined {
    return str(req.cookies?.[this.names.csrf]);
  }
}

const str = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v : undefined);
