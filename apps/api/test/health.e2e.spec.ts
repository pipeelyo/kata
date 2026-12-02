import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { setupApp } from '../src/setup.js';

describe('health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('GET /health → 200', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });

  it('GET /ready → 200 sin dependencias registradas', async () => {
    await request(app.getHttpServer()).get('/ready').expect(200);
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
