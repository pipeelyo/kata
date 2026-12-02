import type { AuthResponse, AuthUser, LoginRequest } from '@repo/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiRequestError } from './client';

const SESSION_KEY = ['session'] as const;

/** Usuario autenticado, o null si no hay sesión (un 401 no es un error de la pantalla). */
export const useSession = () =>
  useQuery({
    queryKey: SESSION_KEY,
    retry: false,
    queryFn: async (): Promise<AuthUser | null> => {
      try {
        return (await api<AuthResponse>('GET', '/auth/me')).user;
      } catch (e) {
        if (e instanceof ApiRequestError && e.status === 401) return null;
        throw e;
      }
    },
  });

export const useLogin = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: LoginRequest) => {
      const res = await api<AuthResponse>('POST', '/auth/login', body);
      // Crea el perfil la primera vez y es idempotente después (identity.profiles).
      await api('POST', '/identity/profiles/me');
      return res;
    },
    onSuccess: ({ user }) => qc.setQueryData(SESSION_KEY, user),
  });
};

export const useLogout = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('POST', '/auth/logout'),
    onSettled: () => {
      // sin sesión no debe quedar nada cacheado del usuario anterior
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== SESSION_KEY[0] });
      qc.setQueryData(SESSION_KEY, null);
    },
  });
};
