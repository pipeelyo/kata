import {
  type Clock,
  ConflictError,
  type DomainError,
  type DomainEventPublisher,
  err,
  ok,
  type Result,
  type UnitOfWork,
} from '../../../../shared-kernel/index.js';
import { Profile, type ProfileId } from '../../domain/profile.js';
import { type ProfileRepository, type ProfileView, toView } from '../ports.js';

/** Crea el perfil de un usuario autenticado la primera vez; si ya existe, lo devuelve (idempotente). */
export class EnsureProfile {
  constructor(
    private readonly repo: ProfileRepository,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    email: string;
  }): Promise<Result<ProfileView, DomainError>> {
    const id = input.userId as ProfileId;
    const existing = await this.repo.findById(id);
    if (existing) return ok(toView(existing));

    const created = Profile.create({ id, email: input.email }, this.clock.now());
    if (!created.ok) return created;
    const profile = created.value;

    return this.uow.run<ProfileView, DomainError>(async () => {
      if (await this.repo.add(profile)) {
        await this.events.publish(profile.pullEvents());
        return ok(toView(profile));
      }
      // Otra petición lo creó a la vez, o el email ya pertenece a otro perfil.
      const raced = await this.repo.findById(id);
      return raced
        ? ok(toView(raced))
        : err(new ConflictError('El email ya está asociado a otro perfil'));
    });
  }
}
