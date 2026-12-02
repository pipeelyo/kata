/** Cada dependencia (BD, etc.) registra una comprobación; /ready las ejecuta todas. */
export interface ReadinessCheck {
  readonly name: string;
  check(): Promise<void>;
}

export const READINESS_CHECKS = Symbol('READINESS_CHECKS');
