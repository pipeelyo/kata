import { useState, type FormEvent } from 'react';
import { ApiRequestError } from '../api/client';
import { useLogin } from '../api/auth';

export function LoginForm() {
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ email, password });
  };

  const error =
    login.error instanceof ApiRequestError && login.error.status === 401
      ? 'Correo o contraseña incorrectos'
      : login.error && 'No pudimos iniciar sesión. Inténtalo de nuevo.';

  return (
    <form onSubmit={submit} aria-labelledby="login-title">
      <h1 id="login-title">Iniciar sesión</h1>
      <label>
        Correo
        <input
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label>
        Contraseña
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={login.isPending}>
        {login.isPending ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
