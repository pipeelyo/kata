// DTOs y tipos compartidos front-back. Se llenan con el primer módulo; a futuro, generados desde OpenAPI.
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
export interface CsrfResponse {
  csrfToken: string;
}
export * from './reservations.js';
