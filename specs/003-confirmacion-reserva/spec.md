# 003 · Confirmación de la reserva (HU3)

## Qué y por qué

El pasajero confirma con datos de pago ficticios y obtiene un boleto con un código de reserva único.
El asiento queda ocupado de forma permanente y se deshabilita para todos. Un reintento nunca crea una
segunda reserva. El cobro real está fuera de alcance.

## Escenarios

1. **Dado** un bloqueo propio y vigente, **cuando** confirma, **entonces** recibe el boleto con un código
   único y el asiento queda reservado.
2. **Dado** una reserva confirmada, **cuando** otros miran el vuelo, **entonces** ven el asiento
   deshabilitado sin recargar.
3. **Dado** un bloqueo vencido o ajeno, **cuando** intenta confirmar, **entonces** se rechaza (409) y, si
   venció, el asiento queda libre.
4. **Dado** una reserva ya hecha, **cuando** se repite la misma solicitud con la misma clave,
   **entonces** recibe la misma respuesta y no hay segunda reserva.

## Casos límite

- Compra de varios asientos (de 1 a 6): un pasajero por asiento, un solo pago por el total y un código
  por asiento. Todo o nada: si un bloqueo venció o el pago se rechaza, no se reserva ninguno.
- Lista vacía, con un asiento repetido o con más de 6: 400. Asientos de vuelos distintos: 409.
- Misma clave con la primera solicitud aún en curso: 409.
- Misma clave con un pedido distinto: 422.
- Sin clave de idempotencia: 400.
- El vuelo se cancela mientras confirma: o la reserva termina antes del cambio, o se rechaza.
- Pago ficticio rechazado: no hay reserva y el pasajero puede reintentar mientras dure el bloqueo.
- SSE caído: quien mira el mapa lo ve ocupado en el siguiente refresco (≤ 5 s).

## Criterios de éxito

| Escenario | Medida                                                               |
| --------- | -------------------------------------------------------------------- |
| C-1       | 0 asientos con más de un titular                                     |
| C-2       | 0 confirmaciones con bloqueo vencido o ajeno                         |
| C-3       | 1 reserva por clave de idempotencia                                  |
| C-4       | 1 código único por reserva; 0 asientos seleccionables tras confirmar |
| T-1, T-2  | visible en ≤ 1 s; con el canal caído, ≤ 5 s                          |
| R-2       | p95 de la escritura ≤ 400 ms                                         |

## Aclaraciones resueltas (2 de diciembre de 2026)

- El boleto se muestra **solo en pantalla**; no hay descarga en PDF.
