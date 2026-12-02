import { type JWTVerifyGetKey, jwtVerify } from 'jose';
import type { AuthenticatedUser } from './auth.types.js';

export const JWT_VERIFIER = Symbol('JWT_VERIFIER');

// Solo asimétricos: así un token HS256 firmado con una llave pública no pasa (alg confusion).
const ALGORITHMS = ['ES256', 'RS256', 'EdDSA'];

export class JwtVerifier {
  constructor(
    private readonly getKey: JWTVerifyGetKey,
    private readonly issuer: string,
    private readonly audience = 'authenticated',
  ) {}

  /** Devuelve el usuario, o null si el token no es válido por cualquier razón. */
  async verify(token: string): Promise<AuthenticatedUser | null> {
    try {
      const { payload } = await jwtVerify(token, this.getKey, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ALGORITHMS,
      });
      if (typeof payload.sub !== 'string') return null;
      return {
        id: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : null,
        roles: extractRoles(payload.app_metadata),
      };
    } catch {
      return null;
    }
  }
}

function extractRoles(appMetadata: unknown): string[] {
  const roles = (appMetadata as { roles?: unknown } | undefined)?.roles;
  return Array.isArray(roles) ? roles.filter((r): r is string => typeof r === 'string') : [];
}
