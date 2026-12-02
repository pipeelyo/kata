import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator.js';
import { READINESS_CHECKS, type ReadinessCheck } from './readiness.js';

@Public()
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(@Inject(READINESS_CHECKS) private readonly checks: ReadinessCheck[]) {}

  /** Liveness: el proceso responde. No toca dependencias. */
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  /** Readiness: las dependencias responden. Cloud Run lo usa para el health check. */
  @Get('ready')
  async ready() {
    const results = await Promise.all(
      this.checks.map(async (c) => {
        try {
          await c.check();
          return { name: c.name, ok: true };
        } catch {
          return { name: c.name, ok: false };
        }
      }),
    );
    if (results.some((r) => !r.ok)) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks: results });
    }
    return { status: 'ready', checks: results };
  }
}
