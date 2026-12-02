# ADR-009: Patrones de código: puertos y adaptadores, CQRS ligero, Result, idempotencia

**Estado:** aceptada

## Contexto

Se quiere un núcleo testeable sin infraestructura y errores de negocio explícitos, sin sobrediseñar.

## Decisión

Arquitectura hexagonal por módulo (puertos en aplicación, adaptadores en infraestructura). CQRS ligero: comandos (escriben, con Unit of Work) separados de consultas (puerto de lectura propio), sin buses ni event sourcing. Repository + Unit of Work para persistencia. Los errores de negocio se devuelven como `Result` (no excepciones); un `Err` hace rollback. Las escrituras críticas llevarán `Idempotency-Key` (tabla `platform.idempotency_keys` ya creada; el interceptor se añade con la primera escritura crítica). Identificadores UUIDv7.

## Consecuencias

- Casos de uso probables con fakes en memoria, sin Nest ni base de datos.
- Más archivos y capas que un CRUD directo; es el precio del aislamiento.
- Los controladores traducen `Result` a HTTP en un único punto (`unwrap`).

## Se revisa cuando

Un módulo resulte ser CRUD trivial donde las capas sobren (se puede simplificar ese módulo), o las consultas pidan modelos de lectura independientes.
