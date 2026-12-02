# kata · Reservas de vuelos en tiempo real

Prototipo en monorepo: búsqueda de vuelos, bloqueo temporal de asientos, confirmación con pago ficticio y ocupación en vivo.

```
backend    NestJS, monolito modular hexagonal (flights, reservations, identity, audit)
frontend   Angular (signals y RxJS)
shared     DTOs y tipos de eventos (contratos REST y SSE)
docs       architecture.md, ia.md, deploy.md y adr/
```

Diseño y decisiones: [docs/architecture.md](docs/architecture.md).

## Correr todo en local (sin Supabase)

Requisitos: Node 24 (`.nvmrc`; `nvm use`), pnpm habilitado con `corepack enable`, y Docker abierto. Puertos libres: 4200, 8080 y 54329.

```bash
pnpm local
```

Instala, levanta Postgres, crea `backend/.env.local` si no existe, aplica migraciones y datos de demostración, y deja la API (`:8080`) y el front (`:4200`) corriendo. `Ctrl+C` detiene API y front; la base se detiene con `docker compose stop`.

Abre http://localhost:4200. Usuarios de demostración: `ana@local.test`, `beto@local.test` y `admin@local.test`; la contraseña es `LOCAL_AUTH_PASSWORD` de tu `.env.local`. Para ver el tiempo real, abre dos navegadores (o una ventana privada) con usuarios distintos en el mismo vuelo. Ruta de ejemplo: BOG → MDE, mañana.

El seed crea vuelos para hoy y dos días más; se refrescan al volver a ejecutar `pnpm local`.

Cambiar el estado de un vuelo: entra con `admin@local.test` y abre «Administrar vuelos» (por API, solo ADMIN: `PATCH /api/flights/:id/status` con `{"status":"DELAYED"}`).

## Pruebas

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kata pnpm test
```

Cobertura mínima exigida (CI falla por debajo): 90 % de líneas y ramas. En la API suma unitarias e integración, así que solo se mide con `TEST_DATABASE_URL`; en el front la miden las pruebas de `ng test`.

Incluye la prueba de concurrencia: 20 solicitudes simultáneas sobre el mismo asiento dan un 200 y 19 respuestas 409 (`backend/test/reservations.e2e.spec.ts`). Mediciones: [specs/results.md](specs/results.md). La base debe estar migrada y con el seed (`pnpm local` lo hace). Sin `TEST_DATABASE_URL`, las pruebas contra Postgres se omiten.

Resto de verificaciones: `pnpm lint`, `pnpm typecheck`, `pnpm boundaries`, `pnpm build`.

## Con Supabase

Copia `backend/.env.example` a `backend/.env`, rellénalo y ejecuta `pnpm --filter @repo/api prisma:migrate`; arranca con `pnpm --filter @repo/api dev`. Despliegue: [docs/deploy.md](docs/deploy.md).

## Presentación

`presentacion/` es HTML estático (no entra en Docker). `.github/workflows/pages.yml` la publica en GitHub Pages al hacer push a `main`; antes hay que activar **Settings > Pages > Source: GitHub Actions**.

## Añadir un módulo

Parte de [docs/module-template/notes](docs/module-template/notes). Reglas, verificadas por `pnpm boundaries`: un módulo no importa a otro (se unen en `backend/src/composition`), sin JOINs ni FKs entre schemas, y el dominio no depende de frameworks.
