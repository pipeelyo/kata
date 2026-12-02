import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { RolesGuard } from './roles.guard.js';

const ctx = (roles: string[] | undefined, user: unknown) =>
  ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    __roles: roles,
  }) as unknown as ExecutionContext;

const guard = (required: string[] | undefined) => {
  const reflector = { getAllAndOverride: () => required } as unknown as Reflector;
  return new RolesGuard(reflector);
};

describe('RolesGuard', () => {
  it('sin @Roles deja pasar', () => {
    expect(guard(undefined).canActivate(ctx(undefined, { roles: [] }))).toBe(true);
  });
  it('pasa si el usuario tiene alguno de los roles', () => {
    expect(guard(['ADMIN', 'OPS']).canActivate(ctx([], { roles: ['OPS'] }))).toBe(true);
  });
  it('403 si no tiene el rol o no hay usuario', () => {
    expect(() => guard(['ADMIN']).canActivate(ctx([], { roles: ['USER'] }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard(['ADMIN']).canActivate(ctx([], undefined))).toThrow(ForbiddenException);
  });
});
