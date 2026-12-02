import { type INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { resolve } from 'node:path';
import type { Env } from './platform/config/env.js';

/** Configuración común de la app; la usan main.ts y las pruebas e2e. */
export function setupApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.useLogger(app.get(Logger));
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { frameAncestors: ["'none'"] } },
      xFrameOptions: { action: 'deny' },
    }),
  );
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  // La API vive bajo /api: sus rutas no chocan con las pantallas del front (/flights, …).
  app.setGlobalPrefix('api', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'ready', method: RequestMethod.GET },
    ],
  });
  const webRoot = config.get('WEB_ROOT', { infer: true });
  if (webRoot) serveWeb(app as NestExpressApplication, resolve(webRoot));
  app.enableShutdownHooks();
}

/** Front y API en el mismo origen: así las cookies de sesión nunca son «de terceros». */
function serveWeb(app: NestExpressApplication, root: string): void {
  app.useStaticAssets(root, {
    index: false,
    redirect: false,
    setHeaders: (res: Response, file: string) => {
      // Solo los js/css llevan hash en el nombre.
      if (/\.(js|css)$/.test(file)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  });
  // Cualquier otra navegación es una ruta de Angular.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const api = /^\/(api|health|ready)(\/|$)/.test(req.path);
    if (api || (req.method !== 'GET' && req.method !== 'HEAD') || !req.accepts('html'))
      return next();
    res.sendFile('index.html', { root, headers: { 'Cache-Control': 'no-cache' } });
  });
}
