import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/platform/database/prisma.service.js';
import { setupApp } from '../src/setup.js';

describe('health (e2e)', () => {
  let app: INestApplication;
  const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]) };

  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .compile()
    ).createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('GET /health → 200', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });

  it('GET /ready → 200 cuando la BD responde', async () => {
    const res = await request(app.getHttpServer()).get('/ready').expect(200);
    expect(res.body.checks).toEqual([{ name: 'database', ok: true }]);
  });

  it('GET /ready → 503 cuando la BD falla, sin filtrar el error', async () => {
    prisma.$queryRaw.mockRejectedValueOnce(new Error('password authentication failed'));
    const res = await request(app.getHttpServer()).get('/ready').expect(503);
    expect(res.body.checks).toEqual([{ name: 'database', ok: false }]);
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('devuelve x-request-id y respeta el recibido', async () => {
    const res = await request(app.getHttpServer()).get('/health').set('x-request-id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('helmet pone cabeceras de seguridad y CORS solo permite la lista blanca', async () => {
    const ok = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://allowed.test');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
    expect(ok.headers['access-control-allow-origin']).toBe('http://allowed.test');
    const bad = await request(app.getHttpServer()).get('/health').set('Origin', 'http://evil.test');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
