import {
  Inject,
  Injectable,
  Logger,
  type BeforeApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FlightEvent } from '@repo/contracts';
import pg from 'pg';
import { Subject } from 'rxjs';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { EVENT_BUS, type EventBus } from '../events/event-bus.js';

const CHANNEL = 'flight_events';
const TYPES = ['SeatHeld', 'SeatReleased', 'SeatBooked', 'FlightStatusChanged'];

/**
 * Observer: recibe del bus los eventos que salen del outbox y los reparte a los streams SSE.
 * Con LISTEN_DATABASE_URL pasan por pg_notify, así llegan a los clientes de TODAS las instancias.
 */
@Injectable()
export class RealtimeHub implements OnModuleInit, BeforeApplicationShutdown {
  private readonly log = new Logger(RealtimeHub.name);
  private listener?: pg.Client;
  private stopped = false;
  readonly events$ = new Subject<FlightEvent>();

  constructor(
    @Inject(EVENT_BUS) private readonly bus: EventBus,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    const url = this.config.get('LISTEN_DATABASE_URL', { infer: true });
    for (const type of TYPES) {
      this.bus.subscribe(type, async (e) => {
        const message = { type: e.type, ...e.after } as FlightEvent;
        if (url)
          await this.prisma.$executeRaw`SELECT pg_notify(${CHANNEL}, ${JSON.stringify(message)})`;
        else this.events$.next(message);
      });
    }
    if (url) await this.listen(url);
  }

  private async listen(url: string): Promise<void> {
    const client = new pg.Client({ connectionString: url });
    client.on('notification', (n) => this.events$.next(JSON.parse(n.payload!) as FlightEvent));
    // Si la conexión cae se reintenta; lo perdido se corrige cuando el cliente reconecta o recarga.
    client.on('error', (e) => {
      this.log.error(`LISTEN: ${e.message}`);
      // Se vuelve a mirar al disparar: el apagado puede llegar con el reintento ya programado.
      const retry = () => void (this.stopped || this.listen(url));
      if (!this.stopped) setTimeout(retry, 2000).unref();
    });
    try {
      await client.connect();
      await client.query(`LISTEN ${CHANNEL}`);
      this.listener = client;
    } catch (e) {
      client.emit('error', e as Error);
    }
  }

  // Antes de cerrar el servidor HTTP: este espera a las conexiones abiertas, y el SSE no termina solo.
  async beforeApplicationShutdown(): Promise<void> {
    this.stopped = true;
    this.events$.complete();
    await this.listener?.end();
  }
}
