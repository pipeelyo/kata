import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { ChangeRole } from '../src/modules/identity/application/commands/change-role.js';
import { EnsureProfile } from '../src/modules/identity/application/commands/ensure-profile.js';
import { UpdateMyProfile } from '../src/modules/identity/application/commands/update-my-profile.js';
import { InMemoryProfileRepository } from '../src/modules/identity/application/identity.fake.js';
import type { ProfileQueries } from '../src/modules/identity/application/ports.js';
import { GetProfile } from '../src/modules/identity/application/queries/get-profile.js';
import { ListProfiles } from '../src/modules/identity/application/queries/list-profiles.js';
import { IDENTITY_USE_CASES } from '../src/modules/identity/identity.tokens.js';
import { JWT_VERIFIER } from '../src/platform/auth/jwt-verifier.js';
import { ROLE_RESOLVER } from '../src/platform/auth/role-resolver.js';
import { PrismaService } from '../src/platform/database/prisma.service.js';
import {
  CollectingPublisher,
  FakeUnitOfWork,
  fixedClock,
} from '../src/shared-kernel/testing.fake.js';
import { setupApp } from '../src/setup.js';

const ADMIN = '018f0000-0000-7000-8000-00000000000a';
const USER = '018f0000-0000-7000-8000-00000000000b';

describe('identity (e2e)', () => {
  let app: INestApplication;
  const repo = new InMemoryProfileRepository(); // una sola instancia: los casos de uso la capturan
  const events = new CollectingPublisher();

  beforeAll(async () => {
    const view = (id: string) => {
      const p = repo.rows.get(id);
      return p
        ? {
            id: p.id,
            email: p.email,
            displayName: p.displayName,
            role: p.role,
            createdAt: p.createdAt,
            updatedAt: p.updatedAt,
          }
        : null;
    };
    const queries: ProfileQueries = {
      getById: async (id) => view(id),
      list: async () => ({ items: [...repo.rows.keys()].map((i) => view(i)!), nextCursor: null }),
      roleOf: async (id) => repo.rows.get(id)?.role ?? null,
    };
    app = (
      await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PrismaService)
        .useValue({ $queryRaw: vi.fn() })
        // El "token" de la cookie es directamente el id del usuario.
        .overrideProvider(JWT_VERIFIER)
        .useValue({
          verify: async (t: string) =>
            t.startsWith('018f') ? { id: t, email: `${t}@x.test` } : null,
        })
        .overrideProvider(ROLE_RESOLVER)
        .useValue({
          rolesFor: async (id: string) => (repo.rows.get(id) ? [repo.rows.get(id)!.role] : []),
        })
        .overrideProvider(IDENTITY_USE_CASES)
        .useFactory({
          factory: () => {
            const d = [repo, new FakeUnitOfWork(), events, fixedClock()] as const;
            return {
              ensure: new EnsureProfile(...d),
              updateMine: new UpdateMyProfile(...d),
              changeRole: new ChangeRole(...d),
              get: new GetProfile(queries),
              list: new ListProfiles(queries),
            };
          },
        })
        .compile()
    ).createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  beforeEach(() => {
    repo.rows.clear();
    repo.seed(ADMIN, 'ADMIN');
    events.events = [];
  });

  // CSRF real: se pide un token (cookie + valor) y luego se repite en el header.
  const agent = async (id: string) => {
    const a = request.agent(app.getHttpServer());
    const t = (await a.get('/api/auth/csrf')).body.csrfToken as string;
    (a as unknown as { jar: { setCookie(c: string): void } }).jar.setCookie(
      `kata_at=${id}; Path=/`,
    );
    return { a, t };
  };

  it('POST /identity/profiles/me crea el perfil y GET /me lo devuelve', async () => {
    const { a, t } = await agent(USER);
    const created = await a.post('/api/identity/profiles/me').set('x-csrf-token', t).expect(200);
    expect(created.body).toMatchObject({ id: USER, role: 'USER' });
    expect(events.events.map((e) => e.type)).toEqual(['identity.profile.created']);
    const me = await a.get('/api/identity/profiles/me').expect(200);
    expect(me.body.id).toBe(USER);
  });

  it('sin sesión → 401', async () => {
    await request(app.getHttpServer()).get('/api/identity/profiles/me').expect(401);
  });

  it('RBAC: un USER no puede listar ni cambiar roles (403); un ADMIN sí', async () => {
    repo.seed(USER, 'USER');
    const u = await agent(USER);
    await u.a.get('/api/identity/profiles').expect(403);
    await u.a
      .patch(`/api/identity/profiles/${USER}/role`)
      .set('x-csrf-token', u.t)
      .send({ role: 'ADMIN' })
      .expect(403);
    expect(repo.rows.get(USER)?.role).toBe('USER');

    const ad = await agent(ADMIN);
    const list = await ad.a.get('/api/identity/profiles').expect(200);
    expect(list.body.items).toHaveLength(2);
    const res = await ad.a
      .patch(`/api/identity/profiles/${USER}/role`)
      .set('x-csrf-token', ad.t)
      .send({ role: 'ADMIN' })
      .expect(200);
    expect(res.body.role).toBe('ADMIN');
  });

  it('un usuario sin perfil no tiene ningún rol (403 en rutas de ADMIN)', async () => {
    const { a } = await agent(USER);
    await a.get('/api/identity/profiles').expect(403);
  });

  it('errores de negocio → HTTP: último ADMIN 409, inexistente 404', async () => {
    const { a, t } = await agent(ADMIN);
    await a
      .patch(`/api/identity/profiles/${ADMIN}/role`)
      .set('x-csrf-token', t)
      .send({ role: 'USER' })
      .expect(409);
    await a
      .patch(`/api/identity/profiles/${USER}/role`)
      .set('x-csrf-token', t)
      .send({ role: 'USER' })
      .expect(404);
    await a.get(`/api/identity/profiles/${USER}`).expect(404);
  });

  it('validación de entrada → 400', async () => {
    const { a, t } = await agent(ADMIN);
    await a
      .patch(`/api/identity/profiles/${ADMIN}/role`)
      .set('x-csrf-token', t)
      .send({ role: 'ROOT' })
      .expect(400);
    await a
      .patch('/api/identity/profiles/no-es-uuid/role')
      .set('x-csrf-token', t)
      .send({ role: 'USER' })
      .expect(400);
    await a.get('/api/identity/profiles?limit=9999').expect(400);
    await a
      .patch('/api/identity/profiles/me')
      .set('x-csrf-token', t)
      .send({ displayName: '' })
      .expect(400);
    await a
      .patch('/api/identity/profiles/me')
      .set('x-csrf-token', t)
      .send({ displayName: 'Ana', extra: 1 })
      .expect(400);
  });

  it('PATCH /me actualiza el nombre y permite null para borrarlo', async () => {
    const { a, t } = await agent(ADMIN);
    const r = await a
      .patch('/api/identity/profiles/me')
      .set('x-csrf-token', t)
      .send({ displayName: 'Ana' })
      .expect(200);
    expect(r.body.displayName).toBe('Ana');
    const r2 = await a
      .patch('/api/identity/profiles/me')
      .set('x-csrf-token', t)
      .send({ displayName: null })
      .expect(200);
    expect(r2.body.displayName).toBeNull();
  });
});
