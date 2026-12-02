# kata · Reservas de vuelos en tiempo real

Prototipo de un sistema de reservas de vuelos en tiempo real:

- **Buscar vuelos** por origen, destino y fecha; estados y sillas disponibles cambian sin recargar.
- **Bloquear un asiento** 5 minutos; los demás lo ven al instante.
- **Confirmar** con pago ficticio y obtener un código de reserva único.
- **Dashboard de ocupación** en vivo (disponibles, bloqueados y ocupados).

**Aplicación desplegada:** https://kata-api-741064653110.us-east1.run.app

Documentación detallada: [arquitectura y decisiones](docs/architecture.md) · [uso de IA](docs/ia.md) · [despliegue](docs/deploy.md) · [especificaciones](specs/README.md) · [documento de arquitectura publicado](https://pipeelyo.github.io/kata/).

## Arquitectura

Monolito modular hexagonal en un monorepo. El front escribe por REST y recibe los cambios por Server-Sent Events (SSE).

```mermaid
flowchart LR
  A[Angular] -- REST con cookies httpOnly --> N[NestJS<br/>flights · reservations · identity · audit]
  N -- SSE --> A
  N -- SQL y outbox --> P[(Postgres<br/>un schema por módulo)]
  P -- LISTEN/NOTIFY --> N
  C[pg_cron] -- expira bloqueos --> P
  N -- autenticación --> S[Supabase Auth]
```

La doble venta se evita con un `UPDATE` condicional sobre el asiento y una restricción `UNIQUE` en las reservas.

## Estructura

```
backend    NestJS, monolito modular hexagonal (flights, reservations, identity, audit)
frontend   Angular (signals y RxJS)
shared     DTOs y tipos de eventos (contratos REST y SSE)
docs       architecture.md, ia.md, deploy.md y adr/
specs      especificaciones, contratos y mediciones
packages   configuración compartida de TypeScript y ESLint
```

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
