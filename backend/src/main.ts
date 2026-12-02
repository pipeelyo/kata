import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import type { Env } from './platform/config/env.js';
import { setupApp } from './setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  setupApp(app);
  // Cloud Run está detrás de un proxy: necesario para que el rate limit vea la IP real.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  await app.listen(
    app.get<ConfigService<Env, true>>(ConfigService).get('PORT', { infer: true }),
    '0.0.0.0',
  );
}

void bootstrap();
