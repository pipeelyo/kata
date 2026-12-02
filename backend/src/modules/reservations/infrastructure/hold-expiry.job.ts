import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../platform/config/env.js';
import { ExpireHolds } from '../application/release-seats.js';

/** Job de liberación de bloqueos vencidos. Seguro con varias instancias: el UPDATE es atómico. */
@Injectable()
export class HoldExpiryJob implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(HoldExpiryJob.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<unknown> | null = null;

  constructor(
    @Inject(ExpireHolds) private readonly expire: ExpireHolds,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const ms = this.config.get('EXPIRE_POLL_MS', { infer: true });
    if (ms <= 0) return; // 0 lo apaga (pruebas)
    this.timer = setInterval(() => {
      this.running ??= this.expire
        .execute()
        .catch((e: unknown) => this.log.error(`expiración: ${String(e)}`))
        .finally(() => (this.running = null));
    }, ms);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }
}
