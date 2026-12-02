// DTOs y tipos que usan la API y el front: contratos REST y eventos SSE.
export interface ApiError {
  code: string;
  message: string;
  requestId?: string;
}

// --- /auth/* ---
export interface AuthUser {
  id: string;
  email: string;
}
export interface LoginRequest {
  email: string;
  password: string;
}
export interface AuthResponse {
  user: AuthUser;
}
export interface RegisterResponse {
  /** `null`: la cuenta se creó y falta confirmar el correo. */
  user: AuthUser | null;
}
export interface CsrfResponse {
  csrfToken: string;
}
export * from './reservations.js';
