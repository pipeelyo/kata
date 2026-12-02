import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { resetCsrfForTests } from './api/client';

type Handler = (init: RequestInit) => { status: number; body?: unknown };
let routes: Record<string, Handler>;
let calls: { url: string; init: RequestInit }[];

beforeEach(() => {
  calls = [];
  resetCsrfForTests();
  routes = { 'GET /auth/csrf': () => ({ status: 200, body: { csrfToken: 'tok' } }) };
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      const h = routes[`${init.method ?? 'GET'} ${url.replace(/^\/api/, '')}`];
      const r = h ? h(init) : { status: 404 };
      return Promise.resolve(new Response(r.body === undefined ? null : JSON.stringify(r.body), r));
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const renderApp = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );

describe('App', () => {
  it('sin sesión muestra el login; al entrar envía cookies y CSRF y muestra al usuario', async () => {
    let logged = false;
    routes['GET /auth/me'] = () =>
      logged
        ? { status: 200, body: { user: { id: '1', email: 'a@b.co' } } }
        : { status: 401, body: { message: 'x' } };
    routes['POST /auth/login'] = () => {
      logged = true;
      return { status: 200, body: { user: { id: '1', email: 'a@b.co' } } };
    };
    routes['POST /identity/profiles/me'] = () => ({ status: 200, body: {} });

    renderApp();
    await userEvent.type(await screen.findByLabelText('Correo'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(/Sesión iniciada como a@b.co/)).toBeInTheDocument();
    const login = calls.find((c) => c.url.endsWith('/auth/login'))!;
    expect(login.init.credentials).toBe('include');
    expect((login.init.headers as Record<string, string>)['X-CSRF-Token']).toBe('tok');
    expect(login.init.body).toBe(JSON.stringify({ email: 'a@b.co', password: 'secreto' }));
    expect(calls.some((c) => c.url.endsWith('/identity/profiles/me'))).toBe(true);
  });

  it('credenciales inválidas muestran un error sin detalles del servidor', async () => {
    routes['GET /auth/me'] = () => ({ status: 401, body: {} });
    routes['POST /auth/login'] = () => ({ status: 401, body: { message: 'Invalid login' } });

    renderApp();
    await userEvent.type(await screen.findByLabelText('Correo'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'mala');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos');
  });

  it('cerrar sesión vuelve al login', async () => {
    let logged = true;
    routes['GET /auth/me'] = () =>
      logged
        ? { status: 200, body: { user: { id: '1', email: 'a@b.co' } } }
        : { status: 401, body: {} };
    routes['POST /auth/logout'] = () => {
      logged = false;
      return { status: 204 };
    };

    renderApp();
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));
    await waitFor(() => expect(screen.getByLabelText('Correo')).toBeInTheDocument());
  });
});
