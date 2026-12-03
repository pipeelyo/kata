# 002 · Bloqueo temporal de asiento (HU2)

## Qué y por qué

Un pasajero elige un asiento en el mapa y queda bloqueado para él durante 5 minutos mientras completa
sus datos. Los demás lo ven ocupado de inmediato. Es lo que impide la doble reserva.

## Escenarios

1. **Dado** un asiento libre, **cuando** el pasajero lo elige, **entonces** queda bloqueado a su nombre
   con vencimiento a los 5 minutos.
2. **Dado** otros pasajeros mirando el mismo vuelo, **cuando** se bloquea un asiento, **entonces** lo ven
   ocupado sin recargar y sin saber quién lo tiene.
3. **Dado** dos pasajeros, **cuando** piden el mismo asiento a la vez, **entonces** exactamente uno lo
   obtiene y el otro recibe un rechazo (409) y ve su mapa actualizado.
4. **Dado** un bloqueo propio, **cuando** el pasajero lo libera, **entonces** el asiento vuelve a estar
   libre para todos.
5. **Dado** un bloqueo sin confirmar, **cuando** pasan 5 minutos, **entonces** el asiento vuelve a estar
   libre y los demás lo ven.

## Casos límite

- Elige otro asiento libre del mismo vuelo: se suma a los que ya tiene, hasta 6. El séptimo se rechaza
  (409) y conserva los anteriores.
- Elige un asiento de otro vuelo: los anteriores se liberan en la misma operación. Si el nuevo no está
  disponible, los conserva.
- Solicitudes simultáneas del mismo pasajero: nunca queda con más de 6 bloqueos.
- Bloqueo vencido y aún sin limpiar: otro pasajero puede tomarlo.
- Liberar un bloqueo ajeno: no tiene efecto sobre el asiento.
- Reintento del mismo bloqueo por su titular: el asiento sigue siendo suyo o se rechaza, nunca pasa a
  otro.
- Vuelo cancelado o cerrado: no se puede bloquear.
- SSE caído: reconexión con espera creciente y refresco cada 4 s; al volver, mapa completo.

## Criterios de éxito

| Escenario | Medida                                                                         |
| --------- | ------------------------------------------------------------------------------ |
| C-1       | 0 asientos con más de un titular; 20 solicitudes simultáneas = un 200 y 19 409 |
| T-1       | desde el cambio guardado hasta verlo en pantalla ≤ 1 s (meta propuesta)        |
| T-2       | con el canal caído, desfase ≤ 5 s                                              |
| R-2       | p95 de la escritura ≤ 400 ms                                                   |

## Aclaraciones resueltas (2 de diciembre de 2026)

- Un pasajero tiene **como máximo un asiento bloqueado** a la vez, garantizado por la API.
  **Reemplazada el 3 de diciembre de 2026:** hasta **6 asientos de un mismo vuelo**, cada uno con sus
  propios 5 minutos.
