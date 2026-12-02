import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../platform/auth/auth.types.js';
import { CurrentUser } from '../../../platform/auth/current-user.decorator.js';
import { Roles } from '../../../platform/auth/roles.decorator.js';
import { unwrap } from '../../../platform/http/unwrap.js';
import type { ChangeRole } from '../application/commands/change-role.js';
import type { EnsureProfile } from '../application/commands/ensure-profile.js';
import type { UpdateMyProfile } from '../application/commands/update-my-profile.js';
import type { GetProfile } from '../application/queries/get-profile.js';
import type { ListProfiles } from '../application/queries/list-profiles.js';
import { ChangeRoleDto, ListProfilesQuery, UpdateProfileDto } from './identity.dto.js';
import { IDENTITY_USE_CASES, type IdentityUseCases } from '../identity.tokens.js';

@Controller('identity/profiles')
export class IdentityController {
  private readonly ensure: EnsureProfile;
  private readonly updateMine: UpdateMyProfile;
  private readonly changeRole: ChangeRole;
  private readonly get: GetProfile;
  private readonly list: ListProfiles;

  constructor(@Inject(IDENTITY_USE_CASES) uc: IdentityUseCases) {
    ({
      ensure: this.ensure,
      updateMine: this.updateMine,
      changeRole: this.changeRole,
      get: this.get,
      list: this.list,
    } = uc);
  }

  /** El front lo llama tras el login: crea el perfil la primera vez, y luego solo lo devuelve. */
  @HttpCode(200)
  @Post('me')
  async ensureMine(@CurrentUser() user: AuthenticatedUser) {
    if (!user.email) throw new UnauthorizedException('La sesión no trae email');
    return unwrap(await this.ensure.execute({ userId: user.id, email: user.email }));
  }

  @Get('me')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return unwrap(await this.get.execute({ id: user.id }));
  }

  @Patch('me')
  async updateMyProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return unwrap(await this.updateMine.execute({ userId: user.id, displayName: dto.displayName }));
  }

  @Roles('ADMIN')
  @Get()
  listProfiles(@Query() q: ListProfilesQuery) {
    return this.list.execute(q);
  }

  @Roles('ADMIN')
  @Get(':id')
  async byId(@Param('id', ParseUUIDPipe) id: string) {
    return unwrap(await this.get.execute({ id }));
  }

  @Roles('ADMIN')
  @Patch(':id/role')
  async setRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeRoleDto,
  ) {
    return unwrap(
      await this.changeRole.execute({ actorId: actor.id, targetId: id, role: dto.role }),
    );
  }
}
