import { inject, Injectable } from '@angular/core';
import { FlightEvent } from '@repo/contracts';
import { interval, Observable, retry, Subscription, tap, timer } from 'rxjs';
import { apiUrl } from './api';
import { SessionStore } from './session';

export type ConnectionState = 'live' | 'reconnecting' | 'polling';

/** Adapter: el resto de la app no conoce EventSource. */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly session = inject(SessionStore);

  /**
   * Escucha el canal; reconecta con espera creciente y, mientras está caído, llama a `resync`
   * cada 5 s. Al (re)conectar también resincroniza, para recuperar lo perdido.
   */
  connect(
    flightId: string | null,
    handlers: {
      event: (e: FlightEvent) => void;
      resync: () => void;
      state: (s: ConnectionState) => void;
    },
  ): Subscription {
    let polling: Subscription | undefined;
    const startPolling = () => {
      handlers.state('polling');
      polling ??= interval(5000).subscribe(() => handlers.resync());
    };
    const stopPolling = () => {
      polling?.unsubscribe();
      polling = undefined;
    };

    const source$ = new Observable<FlightEvent>((sub) => {
      const query = flightId ? `?flightId=${flightId}` : '';
      const es = new EventSource(apiUrl(`/events/stream${query}`), { withCredentials: true });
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
            // La cookie pudo vencer: se renueva antes de volver a abrir el canal.
            void this.session.load();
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
}

export const CONNECTION_LABEL: Record<ConnectionState, string> = {
  live: 'En vivo',
  reconnecting: 'Reconectando…',
  polling: 'Actualizando cada 5 s',
};
