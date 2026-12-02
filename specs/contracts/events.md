# Eventos del stream (SSE)

`GET /events/stream?flightId=…` entrega los eventos de ese vuelo. Sin `flightId` (lista de búsqueda)
llegan los de todos los vuelos: la lista actualiza el estado y las sillas disponibles. Hay un latido `ping` cada 25 s. Ningún evento dice quién tiene el
asiento.

| `type`                | Cuándo                                | Campos                            |
| --------------------- | ------------------------------------- | --------------------------------- |
| `SeatHeld`            | se bloquea un asiento                 | `flightId`, `seatId`, `heldUntil` |
| `SeatReleased`        | se libera, se cambia por otro o vence | `flightId`, `seatId`              |
| `SeatBooked`          | se confirma una reserva               | `flightId`, `seatId`              |
| `FlightStatusChanged` | un administrador cambia el estado     | `flightId`, `status`              |

No hay reenvío de eventos perdidos: al reconectar, el cliente pide el estado completo.
