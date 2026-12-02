import { inject, Injectable } from '@angular/core';
import { Subscription } from 'rxjs';
import { apiUrl } from './api';
import { ChannelHandlers, ChannelSource, connectChannel, POLL_MS } from './realtime-channel';
import { ConnectionState } from './realtime-channel';
import { SessionStore } from './session';

export type { ConnectionState };

/** Adapter: el resto de la app no conoce EventSource. */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly session = inject(SessionStore);

  connect(flightId: string | null, handlers: ChannelHandlers): Subscription {
    const query = flightId ? `?flightId=${flightId}` : '';
    return connectChannel(
      () =>
        new EventSource(apiUrl(`/events/stream${query}`), {
          withCredentials: true,
        }) as unknown as ChannelSource,
      handlers,
      // La cookie pudo vencer: se renueva antes de volver a abrir el canal.
      () => void this.session.load(),
    );
  }
}

export const CONNECTION_LABEL: Record<ConnectionState, string> = {
  live: 'En vivo',
  reconnecting: 'Reconectando…',
  polling: `Actualizando cada ${POLL_MS / 1000} s`,
};
