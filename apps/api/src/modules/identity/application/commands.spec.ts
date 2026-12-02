import { beforeEach, describe, expect, it } from 'vitest';
import {
  CollectingPublisher,
  FakeUnitOfWork,
  fixedClock,
} from '../../../shared-kernel/testing.fake.js';
import { ChangeRole } from './commands/change-role.js';
import { EnsureProfile } from './commands/ensure-profile.js';
import { UpdateMyProfile } from './commands/update-my-profile.js';
import { InMemoryProfileRepository } from './identity.fake.js';

const U1 = '018f0000-0000-7000-8000-000000000001';
const U2 = '018f0000-0000-7000-8000-000000000002';

let repo: InMemoryProfileRepository;
let events: CollectingPublisher;
let uow: FakeUnitOfWork;
const deps = () => [repo, uow, events, fixedClock()] as const;

beforeEach(() => {
  repo = new InMemoryProfileRepository();
  events = new CollectingPublisher();
  uow = new FakeUnitOfWork();
});

describe('EnsureProfile', () => {
  it('crea el perfil la primera vez y publica el evento dentro del UnitOfWork', async () => {
    const r = await new EnsureProfile(...deps()).execute({ userId: U1, email: 'a@x.test' });
    expect(r.ok && r.value).toMatchObject({ id: U1, role: 'USER', email: 'a@x.test' });
    expect(events.events.map((e) => e.type)).toEqual(['identity.profile.created']);
    expect(uow.runs).toBe(1);
  });

  it('es idempotente: la segunda vez devuelve el mismo perfil sin eventos ni transacción', async () => {
    const uc = new EnsureProfile(...deps());
    await uc.execute({ userId: U1, email: 'a@x.test' });
    events.events = [];
    const again = await uc.execute({ userId: U1, email: 'a@x.test' });
    expect(again.ok).toBe(true);
    expect(events.events).toHaveLength(0);
    expect(uow.runs).toBe(1);
  });

  it('conflicto si el email ya pertenece a otro perfil', async () => {
    repo.seed(U2, 'USER', 'a@x.test');
    const r = await new EnsureProfile(...deps()).execute({ userId: U1, email: 'a@x.test' });
    expect(!r.ok && r.error.code).toBe('CONFLICT');
    expect(events.events).toHaveLength(0);
  });

  it('error de validación si el email es inválido', async () => {
    const r = await new EnsureProfile(...deps()).execute({ userId: U1, email: 'x' });
    expect(!r.ok && r.error.code).toBe('VALIDATION');
  });
});

describe('UpdateMyProfile', () => {
  it('actualiza el nombre y publica el evento', async () => {
    repo.seed(U1);
    const r = await new UpdateMyProfile(...deps()).execute({ userId: U1, displayName: 'Ana' });
    expect(r.ok && r.value.displayName).toBe('Ana');
    expect(events.events.map((e) => e.type)).toEqual(['identity.profile.updated']);
  });

  it('NOT_FOUND si el perfil no existe; VALIDATION si el nombre es inválido', async () => {
    const uc = new UpdateMyProfile(...deps());
    const missing = await uc.execute({ userId: U1, displayName: 'Ana' });
    expect(!missing.ok && missing.error.code).toBe('NOT_FOUND');
    repo.seed(U1);
    const bad = await uc.execute({ userId: U1, displayName: '' });
    expect(!bad.ok && bad.error.code).toBe('VALIDATION');
    expect(events.events).toHaveLength(0);
  });
});

describe('ChangeRole', () => {
  it('promueve a ADMIN y publica before/after con el actor', async () => {
    repo.seed(U1, 'ADMIN');
    repo.seed(U2, 'USER');
    const r = await new ChangeRole(...deps()).execute({ actorId: U1, targetId: U2, role: 'ADMIN' });
    expect(r.ok && r.value.role).toBe('ADMIN');
    expect(events.events[0]).toMatchObject({
      actorId: U1,
      before: { role: 'USER' },
      after: { role: 'ADMIN' },
    });
  });

  it('no quita el rol al último ADMIN', async () => {
    repo.seed(U1, 'ADMIN');
    const r = await new ChangeRole(...deps()).execute({ actorId: U1, targetId: U1, role: 'USER' });
    expect(!r.ok && r.error.code).toBe('CONFLICT');
    expect(repo.rows.get(U1)?.role).toBe('ADMIN');
    expect(events.events).toHaveLength(0);
  });

  it('permite quitar el rol a un ADMIN si queda otro', async () => {
    repo.seed(U1, 'ADMIN');
    repo.seed(U2, 'ADMIN');
    const r = await new ChangeRole(...deps()).execute({ actorId: U1, targetId: U2, role: 'USER' });
    expect(r.ok && r.value.role).toBe('USER');
  });

  it('mismo rol: éxito sin evento. Perfil inexistente: NOT_FOUND', async () => {
    repo.seed(U2, 'USER');
    const uc = new ChangeRole(...deps());
    const same = await uc.execute({ actorId: U1, targetId: U2, role: 'USER' });
    expect(same.ok).toBe(true);
    expect(events.events).toHaveLength(0);
    const missing = await uc.execute({ actorId: U1, targetId: U1, role: 'ADMIN' });
    expect(!missing.ok && missing.error.code).toBe('NOT_FOUND');
  });
});
