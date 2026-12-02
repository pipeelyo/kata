import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  DomainError,
  err,
  ForbiddenError,
  NotFoundError,
  ok,
  ValidationError,
} from '../../shared-kernel/index.js';
import { unwrap } from './unwrap.js';

describe('unwrap', () => {
  it('devuelve el valor', () => expect(unwrap(ok(1))).toBe(1));

  it.each([
    [new NotFoundError(), 404],
    [new ConflictError(), 409],
    [new ForbiddenError(), 403],
    [new ValidationError('mal'), 400],
    [new DomainError('OTRO', 'x'), 422],
  ])('traduce %o a HTTP %i', (error, status) => {
    expect(() => unwrap(err(error))).toThrow(expect.objectContaining({ status }));
  });
});
