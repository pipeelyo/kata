import { Inject, Injectable } from '@nestjs/common';
import type { RoleResolver } from '../../../platform/auth/role-resolver.js';
import { PROFILE_QUERIES, type ProfileQueries } from '../application/ports.js';

/** Adaptador del puerto de plataforma: los roles viven en identity.profiles. */
@Injectable()
export class ProfileRoleResolver implements RoleResolver {
  constructor(@Inject(PROFILE_QUERIES) private readonly queries: ProfileQueries) {}

  async rolesFor(userId: string): Promise<string[]> {
    const role = await this.queries.roleOf(userId);
    return role ? [role] : [];
  }
}
