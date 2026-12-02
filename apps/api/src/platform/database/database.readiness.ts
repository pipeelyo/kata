import type { ReadinessCheck } from '../health/readiness.js';
import type { PrismaService } from './prisma.service.js';

const TIMEOUT_MS = 2000;

export const databaseReadiness = (prisma: Pick<PrismaService, '$queryRaw'>): ReadinessCheck => ({
  name: 'database',
  async check() {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS).unref(),
    );
    await Promise.race([prisma.$queryRaw`SELECT 1`, timeout]);
  },
});
