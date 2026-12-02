import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { JwtVerifier } from './jwt-verifier.js';

const ISS = 'https://x.supabase.co/auth/v1';
let verifier: JwtVerifier;
let sign: (
  claims?: Record<string, unknown>,
  o?: { iss?: string; aud?: string; exp?: string },
) => Promise<string>;
let otherSign: () => Promise<string>;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' };
  verifier = new JwtVerifier(createLocalJWKSet({ keys: [jwk] }), ISS);
  sign = (claims = {}, o = {}) =>
    new SignJWT({ email: 'a@b.test', ...claims })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
      .setSubject('user-1')
      .setIssuer(o.iss ?? ISS)
      .setAudience(o.aud ?? 'authenticated')
      .setExpirationTime(o.exp ?? '1h')
      .sign(privateKey);
  const other = await generateKeyPair('ES256');
  otherSign = () =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
      .setSubject('user-1')
      .setIssuer(ISS)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(other.privateKey);
});

describe('JwtVerifier', () => {
  it('acepta un token válido y extrae usuario y roles de app_metadata', async () => {
    const user = await verifier.verify(await sign({ app_metadata: { roles: ['ADMIN', 7] } }));
    expect(user).toEqual({ id: 'user-1', email: 'a@b.test', roles: ['ADMIN'] });
  });

  it('sin app_metadata, roles vacío', async () => {
    expect((await verifier.verify(await sign()))?.roles).toEqual([]);
  });

  it('rechaza token expirado', async () => {
    expect(await verifier.verify(await sign({}, { exp: '-1m' }))).toBeNull();
  });

  it('rechaza issuer o audience incorrectos', async () => {
    expect(await verifier.verify(await sign({}, { iss: 'https://evil.test' }))).toBeNull();
    expect(await verifier.verify(await sign({}, { aud: 'anon' }))).toBeNull();
  });

  it('rechaza token firmado con otra llave', async () => {
    expect(await verifier.verify(await otherSign())).toBeNull();
  });

  it('rechaza HS256 (alg confusion) y basura', async () => {
    const hs = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', kid: 'k1' })
      .setSubject('user-1')
      .setIssuer(ISS)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('secret-secret-secret-secret-1234'));
    expect(await verifier.verify(hs)).toBeNull();
    expect(await verifier.verify('no-es-un-jwt')).toBeNull();
  });
});
