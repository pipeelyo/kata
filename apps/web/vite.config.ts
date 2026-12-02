import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// En desarrollo el front llama a /api y Vite lo reenvía a Nest: mismo origen, las cookies
// httpOnly funcionan sin CORS. En producción VITE_API_URL apunta a la API.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.spec.{ts,tsx}'],
  },
});
