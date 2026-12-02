import type { ChangeRole } from './application/commands/change-role.js';
import type { EnsureProfile } from './application/commands/ensure-profile.js';
import type { UpdateMyProfile } from './application/commands/update-my-profile.js';
import type { GetProfile } from './application/queries/get-profile.js';
import type { ListProfiles } from './application/queries/list-profiles.js';

export interface IdentityUseCases {
  ensure: EnsureProfile;
  updateMine: UpdateMyProfile;
  changeRole: ChangeRole;
  get: GetProfile;
  list: ListProfiles;
}
export const IDENTITY_USE_CASES = Symbol('IDENTITY_USE_CASES');
