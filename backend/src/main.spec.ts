import { describe, expect, it, vi } from 'vitest';

const set = vi.fn();
const app = {
  getHttpAdapter: () => ({ getInstance: () => ({ set }) }),
  get: () => ({ get: () => 8123 }),
  listen: vi.fn().mockResolvedValue(undefined),
};
const setupApp = vi.fn();
vi.mock('@nestjs/core', async (original) => ({
  ...(await original<object>()),
  NestFactory: { create: vi.fn().mockResolvedValue(app) },
}));
vi.mock('./app.module.js', () => ({ AppModule: class {} }));
vi.mock('./setup.js', () => ({ setupApp }));

describe('arranque', () => {
  it('configura la app, confía en un proxy y escucha en todas las interfaces', async () => {
    await import('./main.js');
    await vi.waitFor(() => expect(app.listen).toHaveBeenCalledWith(8123, '0.0.0.0'));
    expect(setupApp).toHaveBeenCalledWith(app);
    expect(set).toHaveBeenCalledWith('trust proxy', 1);
  });
});
