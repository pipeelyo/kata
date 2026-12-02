import { afterEach, describe, expect, it, vi } from 'vitest';

describe('arranque de la app', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin sesión lleva a la pantalla de ingreso', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 401 }))),
    );
    document.body.innerHTML = '<app-root></app-root>';
    await import('../main');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Ingresa a tu cuenta'));
    expect(document.body.textContent).toContain('Reservas en tiempo real');
  });
});
