# ADR-002: Todo el acceso a datos pasa por NestJS

**Estado:** aceptada

## Contexto

Supabase ofrece una API de datos directa (PostgREST) y RLS, lo que permitiría que el front consulte la base sin backend. Eso reparte la lógica de negocio y las reglas de autorización entre el cliente y políticas SQL.

## Decisión

El front nunca usa la API de datos de Supabase: solo habla con `apps/api`. La lógica de negocio, la validación y la autorización viven en Nest. Las tablas tienen RLS activado sin políticas para `anon`/`authenticated`, y se les revoca el acceso: si alguien usara la clave pública contra PostgREST, no vería nada.

## Consecuencias

- Un único lugar donde se validan reglas y permisos; el contrato front-back es explícito (`packages/contracts`).
- Cada pantalla necesita un endpoint; se pierde la velocidad de consultar directo desde el cliente.
- Cualquier cambio de esquema pasa por migraciones y por el backend.

## Se revisa cuando

Aparezca un caso de uso de solo lectura, sin reglas de negocio, donde un acceso directo con RLS sea claramente más barato y seguro de mantener.
