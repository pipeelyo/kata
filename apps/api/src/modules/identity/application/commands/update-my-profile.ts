import {
  type Clock,
  type DomainError,
  type DomainEventPublisher,
  err,
  NotFoundError,
  ok,
  type Result,
  type UnitOfWork,
} from '../../../../shared-kernel/index.js';
import type { ProfileId } from '../../domain/profile.js';
import { type ProfileRepository, type ProfileView, toView } from '../ports.js';

export class UpdateMyProfile {
  constructor(
    private readonly repo: ProfileRepository,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    displayName: string | null;
  }): Promise<Result<ProfileView, DomainError>> {
    return this.uow.run<ProfileView, DomainError>(async () => {
      const profile = await this.repo.findById(input.userId as ProfileId);
      if (!profile) return err(new NotFoundError('Perfil no encontrado'));
      const renamed = profile.rename(input.displayName, input.userId, this.clock.now());
      if (!renamed.ok) return renamed;
      await this.repo.save(profile);
      await this.events.publish(profile.pullEvents());
      return ok(toView(profile));
    });
  }
}
