# Uso de IA

Herramienta: Claude (Claude Code).

| Para qué                                 | Qué se aceptó                                                | Qué se corrigió |
| ---------------------------------------- | ------------------------------------------------------------ | --------------- |
| Arquitectura y documento de diseño       | Monolito modular, SSE con refresco cada 5 s, bloqueo atómico | Por completar   |
| Base del repositorio (plataforma, CI/CD) | Por completar                                                | Por completar   |
| Reservas, tiempo real y front Angular    | Por completar                                                | Por completar   |

## Errores que las pruebas detectaron en el código generado

- La migración generada incluía el aviso de actualización del CLI de Prisma y no se podía aplicar.
- Los ids de los datos de ejemplo no tenían forma de UUID y la API respondía 400 al mapa de asientos.

## Puntos del documento de diseño resueltos al implementar

- Rutas: `/seats/:id/hold` y `/bookings` (no `/reservations`).
- La lista de vuelos usa el stream sin `flightId`.
- La expiración la hace un job de la API, no `pg_cron`.
- La confirmación exige asiento en estado `HELD`.
- La clave de idempotencia es única por usuario.
