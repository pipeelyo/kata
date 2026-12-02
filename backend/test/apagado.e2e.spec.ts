// Al reiniciar una instancia, sus canales SSE se cierran para que los clientes reconecten a otra.
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('apagado con canales abiertos', () => {
  it('cerrar la app termina el canal SSE y no se queda colgada', async () => {
    const t = await startApp(1);
    const url = await t.app.getUrl();
    const agent = request.agent(t.app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const login = await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email: 'ana@local.test', password: process.env.LOCAL_AUTH_PASSWORD })
      .expect(200);
    const cookie = [login.headers['set-cookie']]
      .flat()
      .map((c) => c!.split(';')[0])
      .join('; ');
    const stream = await fetch(`${url.replace('[::1]', 'localhost')}/api/events/stream`, {
      headers: { cookie },
    });
    expect(stream.status).toBe(200);

    await t.stop(); // sin el cierre del canal, esto no termina nunca
    await stream.text(); // y el cliente ve el final del canal
  }, 9000); // Cloud Run mata la instancia a los 10 s
});
