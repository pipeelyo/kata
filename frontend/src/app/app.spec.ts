import { afterEach, describe, expect, it, vi } from 'vitest';

describe('arranque de la app', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin sesión muestra la búsqueda de vuelos y ofrece iniciar sesión', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: Request | string) => {
        const url = typeof input === 'string' ? input : input.url;
        const open = url.includes('/api/flights?');
        return Promise.resolve(new Response(open ? '[]' : '{}', { status: open ? 200 : 401 }));
      }),
    );
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener() {}
        close() {}
      },
    );
    document.body.innerHTML = '<app-root></app-root>';
    await import('../main');
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('Encuentra tu próximo vuelo'),
    );
    expect(document.body.textContent).toContain('Iniciar sesión');
  });
});
