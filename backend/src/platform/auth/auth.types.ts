import { DomainError, type Result } from '../../shared-kernel/index.js';

export interface AuthenticatedUser {
  /** `sub` del JWT de Supabase. */
  id: string;
  email: string | null;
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

export class RegistrationError extends DomainError {
  constructor() {
    // Mensaje genérico: no confirma si el correo ya tiene cuenta.
    super(
      'REGISTRATION_FAILED',
      'No se pudo crear la cuenta. Revisa los datos o inicia sesión si ya tienes una.',
    );
  }
}

/** Puerto: quién autentica. Hoy es Supabase Auth; el resto de la app no lo sabe. */
export interface AuthProvider {
  signIn(email: string, password: string): Promise<Result<Session>>;
  /** `null`: la cuenta se creó, pero hay que confirmar el correo antes de entrar. */
  signUp(email: string, password: string): Promise<Result<Session | null>>;
  refresh(refreshToken: string): Promise<Result<Session>>;
  /** Mejor esfuerzo: revoca la sesión en el proveedor. */
  signOut(accessToken: string): Promise<void>;
}

export const AUTH_PROVIDER = Symbol('AUTH_PROVIDER');
