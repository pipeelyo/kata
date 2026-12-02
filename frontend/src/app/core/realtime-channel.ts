import { FlightEvent } from '@repo/contracts';
import { interval, Observable, retry, Subscription, tap, timer } from 'rxjs';

export type ConnectionState = 'live' | 'reconnecting' | 'polling';

/**
 * Refresco de respaldo. 4 s y no 5 para que, sumando la petición, el desfase quede por debajo de 5 s.
 */
export const POLL_MS = 4000;

export interface ChannelSource {
  onopen: (() => void) | null;
  onmessage: ((message: { data: string }) => void) | null;
  onerror: (() => void) | null;
  close(): void;
}

export interface ChannelHandlers {
  event: (e: FlightEvent) => void;
  resync: () => void;
  state: (s: ConnectionState) => void;
}

/**
 * Escucha el canal; reconecta con espera creciente y, mientras está caído, llama a `resync` cada
 * POLL_MS. Al (re)conectar también resincroniza, para recuperar lo perdido.
 */
export function connectChannel(
  open: () => ChannelSource,
  handlers: ChannelHandlers,
  beforeRetry: () => void = () => undefined,
): Subscription {
  let polling: Subscription | undefined;
  const startPolling = () => {
    handlers.state('polling');
    polling ??= interval(POLL_MS).subscribe(() => handlers.resync());
  };
  const stopPolling = () => {
    polling?.unsubscribe();
    polling = undefined;
  };

  const source$ = new Observable<FlightEvent>((sub) => {
    const es = open();
    es.onopen = () => {
      stopPolling();
      handlers.state('live');
      handlers.resync();
    };
    es.onmessage = (m) => sub.next(JSON.parse(m.data) as FlightEvent);
    es.onerror = () => sub.error(new Error('sse'));
    return () => es.close();
  });

  const stream = source$
    .pipe(
      tap({ error: () => startPolling() }),
      retry({
        delay: (_e, attempt) => {
          beforeRetry();
          return timer(Math.min(1000 * 2 ** (attempt - 1), 15_000));
        },
        resetOnSuccess: true,
      }),
    )
    .subscribe((e) => handlers.event(e));
  handlers.state('reconnecting');
  stream.add(stopPolling);
  return stream;
}
