import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(8080),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    // Carpeta del front compilado; si está, la API lo sirve en su mismo origen (la fija la imagen).
    WEB_ROOT: z.string().min(1).optional(),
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
    // Conexión de sesión (no transaction) para LISTEN/NOTIFY entre instancias. Sin ella, los
    // eventos en vivo solo llegan a los clientes de la propia instancia.
    LISTEN_DATABASE_URL: z.string().startsWith('postgres').optional(),
    // `local` = usuarios de demostración sin Supabase. Prohibido en producción.
    AUTH_MODE: z.enum(['supabase', 'local']).default('supabase'),
    LOCAL_AUTH_PASSWORD: z.string().min(8).optional(),
  })
  .refine((e) => e.COOKIE_SAMESITE !== 'none' || e.COOKIE_SECURE, {
    path: ['COOKIE_SAMESITE'],
    message: 'SameSite=None exige COOKIE_SECURE=true',
  })
  .refine((e) => e.AUTH_MODE !== 'local' || e.NODE_ENV !== 'production', {
    path: ['AUTH_MODE'],
    message: 'AUTH_MODE=local no se permite en producción',
  })
  .refine((e) => e.AUTH_MODE !== 'local' || !!e.LOCAL_AUTH_PASSWORD, {
    path: ['LOCAL_AUTH_PASSWORD'],
    message: 'Obligatoria con AUTH_MODE=local',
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
