import { describe, expect, it, vi } from 'vitest';
import { GetProfile } from './queries/get-profile.js';
import { ListProfiles } from './queries/list-profiles.js';
import type { ProfileQueries } from './ports.js';

const queries = (over: Partial<ProfileQueries> = {}): ProfileQueries => ({
  getById: vi.fn().mockResolvedValue(null),
  list: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
  roleOf: vi.fn().mockResolvedValue(null),
  ...over,
});

describe('GetProfile', () => {
  it('NOT_FOUND si no existe', async () => {
    const r = await new GetProfile(queries()).execute({ id: 'x' });
    expect(!r.ok && r.error.code).toBe('NOT_FOUND');
  });
});

describe('ListProfiles', () => {
  it.each([
    [undefined, 50],
    [0, 1],
    [500, 100],
    [20, 20],
  ])('limit %s → %s', async (input, expected) => {
    const q = queries();
    await new ListProfiles(q).execute({ limit: input });
    expect(q.list).toHaveBeenCalledWith({ limit: expected, after: undefined });
  });
});
