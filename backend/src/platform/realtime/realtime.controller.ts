import { Controller, Inject, type MessageEvent, ParseUUIDPipe, Query, Sse } from '@nestjs/common';
import type { FlightEvent } from '@repo/contracts';
import {
  filter,
  interval,
  map,
  merge,
  type Observable,
  takeUntil,
  last,
  defaultIfEmpty,
} from 'rxjs';
import { Public } from '../auth/public.decorator.js';
import { RealtimeHub } from './realtime.hub.js';

@Controller('events')
export class RealtimeController {
  constructor(@Inject(RealtimeHub) private readonly hub: RealtimeHub) {}

  /**
   * Un canal por vuelo. Sin flightId (lista de búsqueda) solo llegan los cambios de estado de vuelos.
   */
  @Public() // los eventos no llevan datos del titular
  @Sse('stream')
  stream(
    @Query('flightId', new ParseUUIDPipe({ optional: true })) flightId?: string,
  ): Observable<MessageEvent> {
    const wanted = (e: FlightEvent) =>
      flightId ? e.flightId === flightId : e.type === 'FlightStatusChanged';
    const done$ = this.hub.events$.pipe(defaultIfEmpty(null), last());
    // Latido: Cloud Run y los proxies cierran conexiones sin tráfico.
    return merge(
      this.hub.events$.pipe(
        filter(wanted),
        map((data) => ({ data })),
      ),
      interval(25_000).pipe(map(() => ({ type: 'ping', data: '' }))),
    ).pipe(takeUntil(done$));
  }
}
