import type { Profile, ProfileId } from '../domain/profile.js';
import type { Role } from '../domain/role.js';

/** Lado de escritura: trabaja con el agregado. */
export interface ProfileRepository {
  findById(id: ProfileId): Promise<Profile | null>;
  /** false si ya existía (id o email); no lanza, para resolver la carrera de dos altas a la vez. */
  add(profile: Profile): Promise<boolean>;
  save(profile: Profile): Promise<void>;
  /** Cuenta ADMIN bloqueando esas filas hasta el fin de la transacción (evita quitar al último en paralelo). */
  countAdminsForUpdate(): Promise<number>;
}
export const PROFILE_REPOSITORY = Symbol('PROFILE_REPOSITORY');

export interface ProfileView {
  id: string;
  email: string;
  displayName: string | null;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProfilePage {
  items: ProfileView[];
  nextCursor: string | null;
}

/** Lado de lectura (CQRS ligero): devuelve vistas, no agregados. */
export interface ProfileQueries {
  getById(id: string): Promise<ProfileView | null>;
  list(params: { limit: number; after?: string }): Promise<ProfilePage>;
  roleOf(id: string): Promise<Role | null>;
}
export const PROFILE_QUERIES = Symbol('PROFILE_QUERIES');

export const toView = (p: Profile): ProfileView => ({
  id: p.id,
  email: p.email,
  displayName: p.displayName,
  role: p.role,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});
