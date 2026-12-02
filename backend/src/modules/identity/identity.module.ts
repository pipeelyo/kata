import { Global, Module } from '@nestjs/common';
import { ROLE_RESOLVER } from '../../platform/auth/role-resolver.js';
import {
  CLOCK,
  type Clock,
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../shared-kernel/index.js';
import { ChangeRole } from './application/commands/change-role.js';
import { EnsureProfile } from './application/commands/ensure-profile.js';
import { UpdateMyProfile } from './application/commands/update-my-profile.js';
import {
  PROFILE_QUERIES,
  PROFILE_REPOSITORY,
  type ProfileQueries,
  type ProfileRepository,
} from './application/ports.js';
import { GetProfile } from './application/queries/get-profile.js';
import { ListProfiles } from './application/queries/list-profiles.js';
import { IDENTITY_USE_CASES, type IdentityUseCases } from './identity.tokens.js';
import { PrismaProfileQueries } from './infrastructure/prisma-profile.queries.js';
import { PrismaProfileRepository } from './infrastructure/prisma-profile.repository.js';
import { ProfileRoleResolver } from './infrastructure/profile-role-resolver.js';
import { IdentityController } from './interface/identity.controller.js';

// Global solo para exponer el puerto ROLE_RESOLVER a platform/auth sin que platform importe el módulo.
@Global()
@Module({
  controllers: [IdentityController],
  providers: [
    { provide: PROFILE_REPOSITORY, useClass: PrismaProfileRepository },
    { provide: PROFILE_QUERIES, useClass: PrismaProfileQueries },
    { provide: ROLE_RESOLVER, useClass: ProfileRoleResolver },
    {
      provide: IDENTITY_USE_CASES,
      inject: [PROFILE_REPOSITORY, PROFILE_QUERIES, UNIT_OF_WORK, DOMAIN_EVENT_PUBLISHER, CLOCK],
      useFactory: (
        repo: ProfileRepository,
        queries: ProfileQueries,
        uow: UnitOfWork,
        events: DomainEventPublisher,
        clock: Clock,
      ): IdentityUseCases => ({
        ensure: new EnsureProfile(repo, uow, events, clock),
        updateMine: new UpdateMyProfile(repo, uow, events, clock),
        changeRole: new ChangeRole(repo, uow, events, clock),
        get: new GetProfile(queries),
        list: new ListProfiles(queries),
      }),
    },
  ],
  exports: [ROLE_RESOLVER],
})
export class IdentityModule {}
