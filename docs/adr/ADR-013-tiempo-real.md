# ADR-013: Tiempo real: SSE, LISTEN/NOTIFY y refresco de respaldo

**Estado:** aceptada

## Contexto

Un cambio de asiento o de vuelo debe verse en otros navegadores en 1 s o menos, aunque estén en otra instancia de la API; si el canal cae, el desfase no debe pasar de 5 s.

## Decisión

SSE desde la API (un canal por vuelo). Entre instancias, `pg_notify` y `LISTEN` sobre una conexión directa o de sesión (`LISTEN_DATABASE_URL`). En el front, `RealtimeService` adapta `EventSource`: reconecta con espera creciente (1 a 15 s) y, mientras tanto, refresca cada 4 s; al reconectar pide el estado completo. La instancia cierra sus canales antes de apagarse.

## Consecuencias

- Solo hace falta empuje del servidor: no hay WebSocket ni broker.
- Sin `LISTEN_DATABASE_URL` solo se puede usar una instancia.
- Los avisos perdidos no se reenvían: se corrigen al reconectar o recargar (con el canal activo no hay refresco periódico).
- Límite: una conexión que muere sin error no se detecta; el latido de 25 s mantiene el canal abierto pero el cliente no lo vigila.

## Se revisa cuando

Haga falta que el cliente envíe mensajes, haya más de tres instancias o miles de conexiones, o se observen canales mudos fuera del entorno de desarrollo (entonces: reconectar al faltar el latido).
