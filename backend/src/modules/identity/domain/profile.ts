import {
  AggregateRoot,
  type Id,
  newEvent,
  err,
  ok,
  type Result,
  ValidationError,
} from '../../../shared-kernel/index.js';
import type { Role } from './role.js';

export type ProfileId = Id<'Profile'>;

export interface ProfileProps {
  id: ProfileId;
  email: string;
  displayName: string | null;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

const MAX_NAME = 80;

export class Profile extends AggregateRoot {
  private constructor(private props: ProfileProps) {
    super();
  }

  /** Perfil nuevo: siempre USER. El primer ADMIN se promueve por SQL (ver README). */
  static create(
    input: { id: ProfileId; email: string },
    now: Date,
  ): Result<Profile, ValidationError> {
    const email = input.email.trim().toLowerCase();
    if (!email.includes('@')) return err(new ValidationError('Email inválido'));
    const profile = new Profile({
      id: input.id,
      email,
      displayName: null,
      role: 'USER',
      createdAt: now,
      updatedAt: now,
    });
    profile.record(
      newEvent({
        type: 'identity.profile.created',
        aggregateType: 'Profile',
        aggregateId: input.id,
        occurredAt: now,
        actorId: input.id,
        before: null,
        after: { role: 'USER' },
      }),
    );
    return ok(profile);
  }

  /** Reconstruye desde la BD, sin eventos. */
  static rehydrate(props: ProfileProps): Profile {
    return new Profile({ ...props });
  }

  get id(): ProfileId {
    return this.props.id;
  }
  get email(): string {
    return this.props.email;
  }
  get displayName(): string | null {
    return this.props.displayName;
  }
  get role(): Role {
    return this.props.role;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  rename(name: string | null, by: string, now: Date): Result<void, ValidationError> {
    const next = name === null ? null : name.trim();
    if (next !== null && (next.length === 0 || next.length > MAX_NAME)) {
      return err(new ValidationError(`El nombre debe tener entre 1 y ${MAX_NAME} caracteres`));
    }
    if (next === this.props.displayName) return ok(undefined);
    const before = { displayNameSet: this.props.displayName !== null };
    this.props = { ...this.props, displayName: next, updatedAt: now };
    this.record(
      newEvent({
        type: 'identity.profile.updated',
        aggregateType: 'Profile',
        aggregateId: this.id,
        occurredAt: now,
        actorId: by,
        before, // sin el nombre: es un dato personal y la auditoría no se puede borrar
        after: { displayNameSet: next !== null },
      }),
    );
    return ok(undefined);
  }

  changeRole(role: Role, by: string, now: Date): void {
    if (role === this.props.role) return;
    const before = { role: this.props.role };
    this.props = { ...this.props, role, updatedAt: now };
    this.record(
      newEvent({
        type: 'identity.profile.role_changed',
        aggregateType: 'Profile',
        aggregateId: this.id,
        occurredAt: now,
        actorId: by,
        before,
        after: { role },
      }),
    );
  }
}
