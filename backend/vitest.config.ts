import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// swc compila los decoradores con metadata, que Nest necesita para la inyección.
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    // La cifra suma unitarias e integración: sin base de datos no se mide ni se exige.
    coverage: {
      enabled: Boolean(process.env.TEST_DATABASE_URL),
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/**/*.spec.ts'],
      reporter: ['text'],
      thresholds: { lines: 90, branches: 90 },
    },
    env: {
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://allowed.test',
      DATABASE_URL: 'postgresql://u:p@localhost:6543/db',
      SUPABASE_URL: 'https://test.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      CSRF_SECRET: 'test-secret-test-secret-test-secret-123',
      COOKIE_SECURE: 'false',
      OUTBOX_POLL_MS: '0',
      ENV_FILE: 'test/no-existe.env',
    },
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
