import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

/**
 * CSRF por doble envío firmado. El token (nonce.firma) viaja en una cookie y debe repetirse
 * en el header X-CSRF-Token. Un sitio atacante no puede leer la respuesta (CORS) ni
 * fabricar una firma válida sin CSRF_SECRET.
 */
@Injectable()
export class CsrfService {
  private readonly secret: string;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    this.secret = config.get('CSRF_SECRET', { infer: true });
  }

  issue(): string {
    const nonce = randomBytes(32).toString('base64url');
    return `${nonce}.${this.sign(nonce)}`;
  }

  verify(cookieToken: string | undefined, headerToken: string | undefined): boolean {
    if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) return false;
    const [nonce, sig] = cookieToken.split('.');
    return !!nonce && !!sig && safeEqual(sig, this.sign(nonce));
  }

  private sign(nonce: string): string {
    return createHmac('sha256', this.secret).update(nonce).digest('base64url');
  }
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
