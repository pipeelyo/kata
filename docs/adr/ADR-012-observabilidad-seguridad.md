# ADR-012: Observabilidad y seguridad como base obligatoria

**Estado:** aceptada

## Contexto

Estas cosas son baratas al principio y muy caras de añadir después.

## Decisión

Observabilidad: logs JSON (`nestjs-pino`) con `request_id` en cada línea y sin cabeceras, query, cuerpo ni datos personales; `/health` (liveness) y `/ready` (readiness con comprobación de base de datos, sin filtrar errores). Seguridad: `helmet`, CORS con lista de orígenes permitidos, rate limiting (más estricto en login), validación de entrada estricta (`whitelist` + `forbidNonWhitelisted`), RBAC por guards, denegar por defecto, ningún secreto en el repo (`.env.example` solo; Secret Manager en GCP), Dependabot y CodeQL en CI.

## Consecuencias

- Postura segura por defecto; cada endpoint nuevo nace protegido.
- Los logs sin datos personales dificultan depurar por usuario; se depura por `request_id`.
- El rate limiting es por instancia (en memoria): con varias instancias el límite efectivo se multiplica.

## Se revisa cuando

Se necesite tracing distribuido/métricas, o el rate limiting por instancia resulte insuficiente (habría que moverlo a un almacén compartido o al borde).
