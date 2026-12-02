# kata

Base de un **monolito modular** (NestJS + React) en un monorepo. Trae la plataforma —autenticación, identidad, auditoría inmutable, outbox de eventos, CI/CD— y **ningún módulo de negocio**: esos se añaden con la plantilla de más abajo.

```
apps/api            NestJS (hexagonal, un módulo = una carpeta en src/modules)
apps/web            React + Vite + TanStack Query
packages/contracts  tipos compartidos front-back
packages/tsconfig, packages/eslint-config
docs/adr            decisiones de arquitectura (ADR-001..012)
docs/deploy.md      despliegue a Cloud Run + Firebase Hosting
docs/module-template  plantilla para un módulo nuevo
```

Por qué está hecho así: [docs/adr/](docs/adr/README.md).

## Requisitos

- Node 24 (`nvm use` lee `.nvmrc`) y pnpm (`corepack enable`; la versión sale de `packageManager`).
- Un proyecto de Supabase (la base de datos y el login son de Supabase; no hay Postgres local).

## Puesta en marcha local

```bash
nvm use && corepack enable
pnpm install                       # también genera el cliente de Prisma
cp apps/api/.env.example apps/api/.env
```

1. Rellena `apps/api/.env` (el archivo está en `.gitignore`; nunca subas secretos). Lo mínimo: `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `CSRF_SECRET` (`openssl rand -base64 48`). Para `http://localhost` deja `COOKIE_SECURE=false`.
2. Aplica las migraciones (crean schemas, rol `app_rw`, auditoría append-only):
   ```bash
   pnpm --filter @repo/api prisma:migrate
   ```
   Fija una vez la contraseña del rol de la app, fuera del repo, y úsala en `DATABASE_URL`:
   `ALTER ROLE app_rw PASSWORD '<secreto>';`
3. Crea un usuario de pruebas en Supabase (**Authentication → Add user**).
4. Arranca todo:
   ```bash
   pnpm dev       # API en :8080 y front en :5173 (el proxy /api evita CORS)
   ```
   Abre http://localhost:5173 e inicia sesión. Un solo `pnpm dev` a la vez: dos procesos compiten por el outbox.
5. El primer ADMIN se promueve por SQL (a partir de ahí, el resto se gestiona por la API). Tras el primer login:
   ```sql
   UPDATE identity.profiles SET role = 'ADMIN' WHERE email = 'tu@correo.com';
   ```

## Comandos

| Comando           | Qué hace                                                                 |
| ----------------- | ------------------------------------------------------------------------ |
| `pnpm dev`        | API + front en modo desarrollo                                           |
| `pnpm lint`       | ESLint en todo el monorepo                                               |
| `pnpm typecheck`  | TypeScript estricto                                                      |
| `pnpm test`       | Vitest (no necesita base de datos)                                       |
| `pnpm boundaries` | Fronteras de arquitectura y de datos (falla si un módulo importa a otro) |
| `pnpm build`      | Compila contracts, API y front                                           |
| `pnpm format`     | Prettier                                                                 |

CI ejecuta lo mismo más la imagen Docker y CodeQL. Despliegue: [docs/deploy.md](docs/deploy.md).

## Añadir un módulo nuevo

Un módulo es una carpeta autocontenida con su propio schema de Postgres. Las reglas no son un acuerdo de palabra: `pnpm boundaries` falla si se rompen.

- Solo se importa de otro módulo su `index.ts`; nunca su dominio ni su infraestructura.
- Sin JOINs, FKs ni SQL entre schemas de módulos distintos: se guarda el id y se pide el dato por la API pública o por eventos.
- `domain` solo usa `shared-kernel`; `application` solo dominio (sin Nest ni Prisma); `interface` no toca `infrastructure`.

La plantilla [`docs/module-template/notes`](docs/module-template/notes) es un módulo completo y funcional (agregado, caso de uso con Result y Unit of Work, repositorio, controlador, test). Pasos:

1. **Copia y renombra**
   ```bash
   cp -r docs/module-template/notes apps/api/src/modules/<modulo>
   ```
   Cambia `notes`/`Note`/`NOTES_*` por tu módulo (nombres de archivos, clases, tokens, evento `<modulo>.<entidad>.<accion>`, schema).
2. **Schema y migración.** En `apps/api/prisma/schema.prisma` añade tu schema a `datasource.schemas` y sus modelos con `@@schema("<modulo>")` (con ids `uuid`, sin relaciones a otros schemas). Crea la migración con `prisma migrate dev --create-only` y añade al final lo de [`docs/module-template/migration.sql`](docs/module-template/migration.sql): permisos de `app_rw`, cierre a `anon`/`authenticated` y RLS.
3. **Registra el módulo** en `apps/api/src/app.module.ts`: `imports: [..., NotesModule]`, importándolo de `./modules/<modulo>/index.js`.
4. **Contrato.** Si el front lo usa, pon los tipos de request/response en `packages/contracts` y llama con `api()` de `apps/web/src/api/client.ts` (ya envía cookies y CSRF).
5. **Verifica**: `pnpm lint && pnpm typecheck && pnpm test && pnpm boundaries`.

Lo que ya te da la plataforma sin código extra: cada evento que publicas queda en el outbox y en `audit.events` (quién, qué, cuándo, antes/después, `request_id`) dentro de la misma transacción; el acceso es denegado por defecto (`@Public()` abre una ruta, `@Roles('ADMIN')` la restringe); la entrada se valida con DTOs estrictos.

Pendiente de la plantilla, a decidir con tu primer módulo con escrituras críticas: la cabecera `Idempotency-Key` (la tabla `platform.idempotency_keys` ya existe; falta el interceptor).
