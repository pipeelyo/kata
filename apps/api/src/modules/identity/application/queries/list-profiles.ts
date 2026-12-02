import type { ProfilePage, ProfileQueries } from '../ports.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export class ListProfiles {
  constructor(private readonly queries: ProfileQueries) {}

  execute(input: { limit?: number; after?: string }): Promise<ProfilePage> {
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    return this.queries.list({ limit, after: input.after });
  }
}
