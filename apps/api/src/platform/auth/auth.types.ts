import { DomainError, type Result } from '../../shared-kernel/index.js';

export interface AuthenticatedUser {
  /** `sub` del JWT de Supabase. */
  id: string;
  email: string | null;
  /** De `app_metadata.roles`: solo el servidor puede escribirlo, el usuario no. */
  roles: string[];
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Segundos de vida del access token. */
  expiresIn: number;
  user: AuthenticatedUser;
}

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super('INVALID_CREDENTIALS', 'Credenciales inválidas');
  }
}

export class InvalidSessionError extends DomainError {
  constructor() {
    super('INVALID_SESSION', 'Sesión inválida o expirada');
  }
}

/** Puerto: quién autentica. Hoy es Supabase Auth; el resto de la app no lo sabe. */
export interface AuthProvider {
  signIn(email: string, password: string): Promise<Result<Session>>;
  refresh(refreshToken: string): Promise<Result<Session>>;
  /** Mejor esfuerzo: revoca la sesión en el proveedor. */
  signOut(accessToken: string): Promise<void>;
}

export const AUTH_PROVIDER = Symbol('AUTH_PROVIDER');
