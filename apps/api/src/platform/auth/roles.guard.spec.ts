import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { RoleResolver } from './role-resolver.js';
import { RolesGuard } from './roles.guard.js';

const ctx = (user: unknown) =>
  ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

const make = (required: string[] | undefined, roles: string[] = []) => {
  const resolver: RoleResolver = { rolesFor: vi.fn().mockResolvedValue(roles) };
  const reflector = { getAllAndOverride: () => required } as unknown as Reflector;
  return { guard: new RolesGuard(reflector, resolver), resolver };
};

describe('RolesGuard', () => {
  it('sin @Roles deja pasar y no consulta roles', async () => {
    const { guard, resolver } = make(undefined);
    await expect(guard.canActivate(ctx({ id: 'u' }))).resolves.toBe(true);
    expect(resolver.rolesFor).not.toHaveBeenCalled();
  });

  it('pasa si el usuario tiene alguno de los roles requeridos', async () => {
    const { guard } = make(['ADMIN', 'OPS'], ['OPS']);
    await expect(guard.canActivate(ctx({ id: 'u' }))).resolves.toBe(true);
  });

  it('403 si no tiene el rol, si no tiene perfil o si no hay usuario', async () => {
    await expect(make(['ADMIN'], ['USER']).guard.canActivate(ctx({ id: 'u' }))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(make(['ADMIN'], []).guard.canActivate(ctx({ id: 'u' }))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(make(['ADMIN'], ['ADMIN']).guard.canActivate(ctx(undefined))).rejects.toThrow(
      ForbiddenException,
    );
  });
});
