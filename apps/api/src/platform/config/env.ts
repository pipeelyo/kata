import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(8080),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    CORS_ORIGINS: z
      .string()
      .min(1)
      .transform((s) =>
        s
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(300),
    // Supavisor (pooler, modo transaction), con el rol app_rw. Nunca la conexión directa.
    DATABASE_URL: z.string().startsWith('postgres'),
    // Conexiones máximas de esta instancia; bajo, porque Supavisor ya agrupa.
    DB_POOL_MAX: z.coerce.number().int().min(1).max(20).default(5),
    // Outbox: cada cuánto se leen eventos pendientes (0 = apagado), tamaño de lote y reintentos.
    OUTBOX_POLL_MS: z.coerce.number().int().min(0).default(2000),
    OUTBOX_BATCH_SIZE: z.coerce.number().int().min(1).max(200).default(20),
    OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
    // Supabase Auth: solo se usa desde el servidor.
    SUPABASE_URL: z.url(),
    SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    // Firma los tokens CSRF.
    CSRF_SECRET: z.string().min(32),
    COOKIE_SECURE: z.stringbool().default(true),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  })
  .refine((e) => e.COOKIE_SAMESITE !== 'none' || e.COOKIE_SECURE, {
    path: ['COOKIE_SAMESITE'],
    message: 'SameSite=None exige COOKIE_SECURE=true',
  });

export type Env = z.infer<typeof schema>;

/** Falla al arrancar, con la lista de variables inválidas, si algo falta. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuración inválida: ${issues}`);
  }
  return parsed.data;
}
