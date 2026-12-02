import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import { ROLES, type Role } from '../domain/role.js';

export class UpdateProfileDto {
  // null borra el nombre; el largo lo valida el dominio.
  @ValidateIf((_, v) => v !== null)
  @IsString()
  displayName!: string | null;
}

export class ChangeRoleDto {
  @IsIn(ROLES)
  role!: Role;
}

export class ListProfilesQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsUUID()
  after?: string;
}
