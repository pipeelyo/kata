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

Requisitos: Node 24 (`.nvmrc`), pnpm vía corepack y Docker.

```bash
nvm use && corepack enable
```

```bash
pnpm install
```

```bash
pnpm --filter @repo/contracts build
```

```bash
docker compose up -d --wait db
```

```bash
cp backend/.env.local.example backend/.env.local
```

```bash
pnpm --filter @repo/api db:setup
```

En una terminal, la API (`:8080`):

```bash
pnpm --filter @repo/api dev:local
```

En otra, el front (`:4200`):

```bash
pnpm --filter @repo/web dev
```

Abre http://localhost:4200. Usuarios de demostración: `ana@local.test`, `beto@local.test` y `admin@local.test`; la contraseña es `LOCAL_AUTH_PASSWORD` de tu `.env.local`. Para ver el tiempo real, abre dos navegadores (o una ventana privada) con usuarios distintos en el mismo vuelo. Ruta de ejemplo: BOG → MDE, mañana.

El seed crea vuelos para hoy y dos días más; para refrescarlos vuelve a ejecutar `db:setup`.

Cambiar el estado de un vuelo (solo ADMIN, con la cookie de sesión y el token CSRF): `PATCH /flights/:id/status` con `{"status":"DELAYED"}`.

## Pruebas

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kata pnpm test
```

Incluye la prueba de concurrencia: 20 solicitudes simultáneas sobre el mismo asiento dan un 200 y 19 respuestas 409 (`backend/test/reservations.e2e.spec.ts`). Sin `TEST_DATABASE_URL`, las pruebas contra Postgres se omiten.

Resto de verificaciones: `pnpm lint`, `pnpm typecheck`, `pnpm boundaries`, `pnpm build`.

## Con Supabase

Copia `backend/.env.example` a `backend/.env`, rellénalo y ejecuta `pnpm --filter @repo/api prisma:migrate`; arranca con `pnpm --filter @repo/api dev`. Despliegue: [docs/deploy.md](docs/deploy.md).

## Presentación

`presentacion/` es HTML estático (no entra en Docker). `.github/workflows/pages.yml` la publica en GitHub Pages al hacer push a `main`; antes hay que activar **Settings > Pages > Source: GitHub Actions**.

## Añadir un módulo

Parte de [docs/module-template/notes](docs/module-template/notes). Reglas, verificadas por `pnpm boundaries`: un módulo no importa a otro (se unen en `backend/src/composition`), sin JOINs ni FKs entre schemas, y el dominio no depende de frameworks.
