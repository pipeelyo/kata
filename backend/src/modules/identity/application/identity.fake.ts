import { Profile, type ProfileId } from '../domain/profile.js';
import type { Role } from '../domain/role.js';
import type { ProfileRepository } from './ports.js';

export class InMemoryProfileRepository implements ProfileRepository {
  readonly rows = new Map<string, Profile>();

  async findById(id: ProfileId) {
    return this.rows.get(id) ?? null;
  }
  async add(p: Profile) {
    if (this.rows.has(p.id) || [...this.rows.values()].some((x) => x.email === p.email))
      return false;
    this.rows.set(p.id, p);
    return true;
  }
  async save(p: Profile) {
    this.rows.set(p.id, p);
  }
  async countAdminsForUpdate() {
    return [...this.rows.values()].filter((p) => p.role === 'ADMIN').length;
  }

  seed(id: string, role: Role = 'USER', email = `${id}@x.test`): Profile {
    const p = Profile.rehydrate({
      id: id as ProfileId,
      email,
      displayName: null,
      role,
      createdAt: new Date('2025-01-01'),
      updatedAt: new Date('2025-01-01'),
    });
    this.rows.set(id, p);
    return p;
  }
}
