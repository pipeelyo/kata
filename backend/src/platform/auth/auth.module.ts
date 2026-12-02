import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { createRemoteJWKSet } from 'jose';
import type { Env } from '../config/env.js';
import { AUTH_PROVIDER } from './auth.types.js';
import { AuthController } from './auth.controller.js';
import { AuthCookies } from './cookies.js';
import { CsrfGuard } from './csrf.guard.js';
import { CsrfService } from './csrf.service.js';
import { JWT_VERIFIER, JwtVerifier } from './jwt-verifier.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LocalAuth } from './local-auth.js';
import { RolesGuard } from './roles.guard.js';
import { SupabaseAuthProvider } from './supabase-auth.provider.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthCookies,
    CsrfService,
    {
      provide: AUTH_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        config.get('AUTH_MODE', { infer: true }) === 'local'
          ? new LocalAuth(config)
          : new SupabaseAuthProvider(config),
    },
    {
      provide: JWT_VERIFIER,
      inject: [ConfigService],
      // JWKS remoto con caché: jose descarga las llaves públicas y las reutiliza.
      useFactory: (config: ConfigService<Env, true>) => {
        if (config.get('AUTH_MODE', { infer: true }) === 'local') return new LocalAuth(config);
        const base = `${config.get('SUPABASE_URL', { infer: true }).replace(/\/$/, '')}/auth/v1`;
        return new JwtVerifier(createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`)), base);
      },
    },
    // Orden de ejecución: CSRF → sesión → roles.
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
