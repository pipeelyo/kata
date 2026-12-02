import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DomainEvent } from '../../shared-kernel/index.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { EVENT_BUS, type EventBus } from './event-bus.js';

interface OutboxRow {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  type: string;
  payload: { before: Record<string, unknown> | null; after: Record<string, unknown> | null };
  actor_id: string | null;
  occurred_at: Date;
}

const toEvent = (r: OutboxRow): DomainEvent => ({
  id: r.id,
  type: r.type,
  aggregateType: r.aggregate_type,
  aggregateId: r.aggregate_id,
  occurredAt: r.occurred_at,
  actorId: r.actor_id,
  before: r.payload.before,
  after: r.payload.after,
});

/**
 * Lee los eventos pendientes del outbox y los entrega al bus. `FOR UPDATE SKIP LOCKED` permite
 * varias instancias a la vez sin duplicar trabajo. Entrega al menos una vez: si un handler falla
 * se reintenta (hasta OUTBOX_MAX_ATTEMPTS; luego queda en la tabla para revisarlo a mano).
 */
@Injectable()
export class OutboxPoller implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(OutboxPoller.name);
  private timer?: NodeJS.Timeout;
  private inFlight: Promise<unknown> = Promise.resolve();
  private readonly pollMs: number;
  private readonly batch: number;
  private readonly maxAttempts: number;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EVENT_BUS) private readonly bus: EventBus,
    @Inject(ConfigService) config: ConfigService<Env, true>,
  ) {
    this.pollMs = config.get('OUTBOX_POLL_MS', { infer: true });
    this.batch = config.get('OUTBOX_BATCH_SIZE', { infer: true });
    this.maxAttempts = config.get('OUTBOX_MAX_ATTEMPTS', { infer: true });
  }

  onModuleInit(): void {
    if (this.pollMs <= 0) return; // 0 desactiva el polling (pruebas)
    this.timer = setInterval(() => {
      this.inFlight = this.inFlight.then(() =>
        this.drainOnce().catch((e: unknown) => this.log.error(`outbox: ${String(e)}`)),
      );
    }, this.pollMs);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.inFlight; // deja terminar el lote en curso antes de cerrar
  }

  /** Procesa un lote. Devuelve cuántos eventos se entregaron. */
  drainOnce(): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<OutboxRow[]>`
          SELECT id, aggregate_type, aggregate_id, type, payload, actor_id, occurred_at
          FROM platform.outbox_events
          WHERE published_at IS NULL AND attempts < ${this.maxAttempts}
          ORDER BY occurred_at, id
          LIMIT ${this.batch}
          FOR UPDATE SKIP LOCKED`;
        let delivered = 0;
        for (const row of rows) {
          try {
            await this.bus.publish(toEvent(row));
            await tx.$executeRaw`UPDATE platform.outbox_events SET published_at = now() WHERE id = ${row.id}::uuid`;
            delivered++;
          } catch (e) {
            await tx.$executeRaw`UPDATE platform.outbox_events SET attempts = attempts + 1 WHERE id = ${row.id}::uuid`;
            this.log.error(
              `outbox: falló la entrega de ${row.type} (${row.id}): ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
        return delivered;
      },
      { maxWait: 5000, timeout: 15_000 },
    );
  }
}
