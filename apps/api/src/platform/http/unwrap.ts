import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { DomainError, Result } from '../../shared-kernel/index.js';

/** Traduce un error de negocio (Result) a su respuesta HTTP. Las excepciones quedan para lo inesperado. */
export function unwrap<T>(result: Result<T, DomainError>): T {
  if (result.ok) return result.value;
  const { code, message } = result.error;
  switch (code) {
    case 'NOT_FOUND':
      throw new NotFoundException(message);
    case 'CONFLICT':
      throw new ConflictException(message);
    case 'FORBIDDEN':
      throw new ForbiddenException(message);
    case 'VALIDATION':
      throw new BadRequestException(message);
    default:
      throw new UnprocessableEntityException(message);
  }
}
