import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RealtimeService } from './realtime.service';
import { SessionStore } from './session';

class FakeSource {
  static all: FakeSource[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  constructor(
    readonly url: string,
    readonly options: object,
  ) {
    FakeSource.all.push(this);
  }
}

describe('RealtimeService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('abre el canal con cookies, entrega eventos y renueva la sesión antes de reintentar', () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeSource);
    const load = vi.fn().mockResolvedValue(null);
    TestBed.configureTestingModule({ providers: [{ provide: SessionStore, useValue: { load } }] });
    const events: unknown[] = [];
    const handlers = { event: (e: unknown) => events.push(e), resync: vi.fn(), state: vi.fn() };
    const service = TestBed.inject(RealtimeService);

    const one = service.connect('f1', handlers);
    const source = FakeSource.all[0]!;
    expect(source.url).toBe('/api/events/stream?flightId=f1');
    expect(source.options).toEqual({ withCredentials: true });
    source.onmessage!({ data: '{"type":"SeatHeld"}' });
    expect(events).toEqual([{ type: 'SeatHeld' }]);
    source.onerror!();
    vi.advanceTimersByTime(1000);
    expect(load).toHaveBeenCalledOnce();
    one.unsubscribe();

    service.connect(null, handlers).unsubscribe();
    expect(FakeSource.all.at(-1)!.url).toBe('/api/events/stream');
  });
});
