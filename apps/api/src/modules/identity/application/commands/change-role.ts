import {
  type Clock,
  ConflictError,
  type DomainError,
  type DomainEventPublisher,
  err,
  NotFoundError,
  ok,
  type Result,
  type UnitOfWork,
} from '../../../../shared-kernel/index.js';
import type { ProfileId } from '../../domain/profile.js';
import type { Role } from '../../domain/role.js';
import { type ProfileRepository, type ProfileView, toView } from '../ports.js';

/** Cambia el rol de un perfil. Quién puede llamarlo (ADMIN) lo decide la capa de interfaz con @Roles. */
export class ChangeRole {
  constructor(
    private readonly repo: ProfileRepository,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    actorId: string;
    targetId: string;
    role: Role;
  }): Promise<Result<ProfileView, DomainError>> {
    return this.uow.run<ProfileView, DomainError>(async () => {
      const target = await this.repo.findById(input.targetId as ProfileId);
      if (!target) return err(new NotFoundError('Perfil no encontrado'));
      if (target.role === input.role) return ok(toView(target)); // nada que cambiar

      // Invariante: siempre debe quedar al menos un ADMIN.
      if (target.role === 'ADMIN' && (await this.repo.countAdminsForUpdate()) <= 1) {
        return err(new ConflictError('No se puede quitar el rol al último administrador'));
      }
      target.changeRole(input.role, input.actorId, this.clock.now());
      await this.repo.save(target);
      await this.events.publish(target.pullEvents());
      return ok(toView(target));
    });
  }
}
