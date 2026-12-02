import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// swc compila los decoradores con metadata, que Nest necesita para la inyección.
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    env: {
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://allowed.test',
      DATABASE_URL: 'postgresql://u:p@localhost:6543/db',
    },
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
