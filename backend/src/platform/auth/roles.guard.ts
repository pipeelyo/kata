import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthedRequest } from './current-user.decorator.js';
import { ROLE_RESOLVER, type RoleResolver } from './role-resolver.js';
import { ROLES } from './roles.decorator.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ROLE_RESOLVER) private readonly resolver: RoleResolver,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(ROLES, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required?.length) return true; // sin @Roles no se consulta la BD
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new ForbiddenException();
    const roles = await this.resolver.rolesFor(user.id);
    if (!required.some((r) => roles.includes(r))) throw new ForbiddenException();
    return true;
  }
}
