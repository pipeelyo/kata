import { describe, expect, it } from 'vitest';
import { Profile, type ProfileId } from './profile.js';

const now = new Date('2026-01-01T00:00:00Z');
const id = '018f0000-0000-7000-8000-000000000001' as ProfileId;

const make = () => {
  const r = Profile.create({ id, email: '  Ana@Example.COM ' }, now);
  if (!r.ok) throw new Error('create falló');
  return r.value;
};

describe('Profile', () => {
  it('se crea como USER, normaliza el email y emite un evento sin datos personales', () => {
    const p = make();
    expect(p.role).toBe('USER');
    expect(p.email).toBe('ana@example.com');
    const [e, ...rest] = p.pullEvents();
    expect(rest).toHaveLength(0);
    expect(e).toMatchObject({
      type: 'identity.profile.created',
      aggregateId: id,
      after: { role: 'USER' },
    });
    expect(JSON.stringify(e)).not.toContain('ana@');
    expect(p.pullEvents()).toHaveLength(0); // pullEvents vacía la lista
  });

  it('rechaza un email sin @', () => {
    const r = Profile.create({ id, email: 'nope' }, now);
    expect(r.ok).toBe(false);
  });

  it('rename valida el largo, recorta y no emite evento si no hay cambio', () => {
    const p = make();
    p.pullEvents();
    expect(p.rename('   ', id, now).ok).toBe(false);
    expect(p.rename('x'.repeat(81), id, now).ok).toBe(false);
    expect(p.rename('  Ana  ', id, now).ok).toBe(true);
    expect(p.displayName).toBe('Ana');
    expect(p.pullEvents()).toHaveLength(1);
    p.rename('Ana', id, now);
    expect(p.pullEvents()).toHaveLength(0);
  });

  it('el evento de rename no incluye el nombre', () => {
    const p = make();
    p.pullEvents();
    p.rename('Ana Pérez', id, now);
    expect(JSON.stringify(p.pullEvents())).not.toContain('Pérez');
  });

  it('changeRole emite before/after solo si cambia', () => {
    const p = make();
    p.pullEvents();
    p.changeRole('USER', id, now);
    expect(p.pullEvents()).toHaveLength(0);
    p.changeRole('ADMIN', 'actor-1', now);
    expect(p.pullEvents()[0]).toMatchObject({
      type: 'identity.profile.role_changed',
      actorId: 'actor-1',
      before: { role: 'USER' },
      after: { role: 'ADMIN' },
    });
  });
});
