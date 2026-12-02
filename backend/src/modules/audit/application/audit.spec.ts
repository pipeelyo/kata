import { describe, expect, it, vi } from 'vitest';
import { newEvent } from '../../../shared-kernel/index.js';
import { RecordAuditEvent } from './commands/record-audit-event.js';
import type { AuditEventRepository } from './ports.js';
import { SearchAuditEvents } from './queries/search-audit-events.js';

const repo = (): AuditEventRepository => ({
  append: vi.fn().mockResolvedValue(undefined),
  search: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
});

const event = (over = {}) =>
  newEvent({
    type: 'identity.profile.role_changed',
    aggregateType: 'Profile',
    aggregateId: 'p-1',
    occurredAt: new Date('2026-01-01T00:00:00Z'),
    actorId: 'actor-1',
    before: { role: 'USER' },
    after: { role: 'ADMIN' },
    ...over,
  });

describe('RecordAuditEvent', () => {
  it('traduce el evento de dominio a registro de auditoría con quién, qué, cuándo, antes/después y request_id', async () => {
    const r = repo();
    const e = event();
    const res = await new RecordAuditEvent(r).execute({ ...e, requestId: 'req-9' });
    expect(res.ok).toBe(true);
    expect(r.append).toHaveBeenCalledWith({
      id: e.id,
      actorId: 'actor-1',
      action: 'identity.profile.role_changed',
      entityType: 'Profile',
      entityId: 'p-1',
      occurredAt: e.occurredAt,
      before: { role: 'USER' },
      after: { role: 'ADMIN' },
      requestId: 'req-9',
    });
  });

  it('request_id es null si no hay', async () => {
    const r = repo();
    await new RecordAuditEvent(r).execute(event());
    expect(vi.mocked(r.append).mock.calls[0]?.[0].requestId).toBeNull();
  });

  it('rechaza eventos incompletos sin escribir nada', async () => {
    const r = repo();
    const res = await new RecordAuditEvent(r).execute(event({ aggregateId: ' ' }));
    expect(!res.ok && res.error.code).toBe('VALIDATION');
    expect(r.append).not.toHaveBeenCalled();
  });

  it('el repositorio no expone update ni delete', () => {
    expect(Object.keys(repo()).sort()).toEqual(['append', 'search']);
  });
});

describe('SearchAuditEvents', () => {
  it.each([
    [undefined, 50],
    [0, 1],
    [1000, 200],
  ])('limit %s → %s', async (input, expected) => {
    const r = repo();
    await new SearchAuditEvents(r).execute({ filter: { entityType: 'Profile' }, limit: input });
    expect(r.search).toHaveBeenCalledWith({
      filter: { entityType: 'Profile' },
      limit: expected,
      after: undefined,
    });
  });
});
