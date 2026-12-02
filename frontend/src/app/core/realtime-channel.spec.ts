// T-21: con el canal cortado, la pantalla se actualiza en menos de 5 s.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChannelSource, connectChannel } from './realtime-channel';

describe('canal en vivo con respaldo', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const sources: ChannelSource[] = [];
    const refreshedAt: number[] = [];
    const states: string[] = [];
    const sub = connectChannel(
      () => {
        const source: ChannelSource = {
          onopen: null,
          onmessage: null,
          onerror: null,
          close: () => undefined,
        };
        sources.push(source);
        return source;
      },
      {
        event: () => undefined,
        resync: () => refreshedAt.push(Date.now()),
        state: (s) => states.push(s),
      },
    );
    return { sources, refreshedAt, states, sub };
  };

  it('caído: nunca pasan 4,5 s sin refrescar (deja margen para la petición)', () => {
    const { sources, refreshedAt, states, sub } = setup();
    sources[0]!.onopen!();
    refreshedAt.length = 0;
    const cutAt = Date.now();
    // Cada reintento vuelve a fallar durante un minuto.
    for (let i = 0; i < 600; i++) {
      sources.at(-1)!.onerror?.();
      vi.advanceTimersByTime(100);
    }
    const gaps = refreshedAt.map((t, i) => t - (refreshedAt[i - 1] ?? cutAt));
    expect(gaps.length).toBeGreaterThan(10);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(4500);
    expect(states.at(-1)).toBe('polling');
    sub.unsubscribe();
  });

  it('al volver: «live», pide el estado completo y deja de refrescar', () => {
    const { sources, refreshedAt, states, sub } = setup();
    sources[0]!.onerror!();
    vi.advanceTimersByTime(1000);
    refreshedAt.length = 0;
    sources.at(-1)!.onopen!();
    expect(states.at(-1)).toBe('live');
    expect(refreshedAt).toHaveLength(1);
    vi.advanceTimersByTime(20_000);
    expect(refreshedAt).toHaveLength(1);
    sub.unsubscribe();
  });
});
