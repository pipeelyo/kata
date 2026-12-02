// El front compilado y la API salen del mismo origen.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('front y API en el mismo origen', () => {
  let app: INestApplication;
  const root = mkdtempSync(join(tmpdir(), 'web-'));

  beforeAll(async () => {
    writeFileSync(join(root, 'index.html'), '<app-root></app-root>');
    writeFileSync(join(root, 'main-ABC.js'), '1');
    vi.stubEnv('WEB_ROOT', root);
    const { AppModule } = await import('../src/app.module.js');
    const { PrismaService } = await import('../src/platform/database/prisma.service.js');
    const { setupApp } = await import('../src/setup.js');
    app = (
      await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PrismaService)
        .useValue({})
        .compile()
    ).createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  const get = (path: string) =>
    request(app.getHttpServer()).get(path).set('Accept', 'text/html,*/*');

  it('una ruta de Angular devuelve index.html, aunque se llame como una de la API', async () => {
    for (const path of ['/', '/login', '/flights/abc/occupancy']) {
      const res = await get(path).expect(200);
      expect(res.text).toContain('<app-root>');
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    }
  });

  it('los archivos con hash se cachean', async () => {
    const res = await get('/main-ABC.js').expect(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('/api y /health siguen siendo la API, no el front', async () => {
    await get('/api/identity/profiles/me').expect(401);
    const missing = await get('/api/no-existe').expect(404);
    expect(missing.text).not.toContain('<app-root>');
    await get('/health').expect(200, { status: 'ok' });
  });
});
