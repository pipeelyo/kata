import { useLogout, useSession } from './api/auth';
import { LoginForm } from './features/login-form';

export function App() {
  const session = useSession();
  const logout = useLogout();

  if (session.isPending) return <p>Cargando…</p>;
  if (session.isError) return <p role="alert">No pudimos contactar con el servidor.</p>;
  if (!session.data) return <LoginForm />;

  return (
    <main>
      <h1>Kata</h1>
      <p>Sesión iniciada como {session.data.email}</p>
      <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>
        Cerrar sesión
      </button>
    </main>
  );
}
