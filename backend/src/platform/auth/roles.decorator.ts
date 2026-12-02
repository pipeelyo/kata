import { SetMetadata } from '@nestjs/common';

export const ROLES = 'roles';
/** RBAC: la ruta exige al menos uno de estos roles. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES, roles);
