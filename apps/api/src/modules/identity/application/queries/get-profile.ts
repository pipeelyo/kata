import {
  err,
  NotFoundError,
  ok,
  type DomainError,
  type Result,
} from '../../../../shared-kernel/index.js';
import type { ProfileQueries, ProfileView } from '../ports.js';

export class GetProfile {
  constructor(private readonly queries: ProfileQueries) {}

  async execute(input: { id: string }): Promise<Result<ProfileView, DomainError>> {
    const view = await this.queries.getById(input.id);
    return view ? ok(view) : err(new NotFoundError('Perfil no encontrado'));
  }
}
