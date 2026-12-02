/** Error de negocio esperado. Se devuelve dentro de un Result; no se lanza. */
export class DomainError {
  constructor(
    readonly code: string,
    readonly message: string,
  ) {}
}

export class NotFoundError extends DomainError {
  constructor(message = 'Recurso no encontrado') {
    super('NOT_FOUND', message);
  }
}

export class ConflictError extends DomainError {
  constructor(message = 'Conflicto con el estado actual') {
    super('CONFLICT', message);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Acción no permitida') {
    super('FORBIDDEN', message);
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super('VALIDATION', message);
  }
}
