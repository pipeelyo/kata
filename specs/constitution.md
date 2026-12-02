# Constitución del prototipo de reservas de vuelos

Principios **no negociables**, tomados del [documento de arquitectura](https://pipeelyo.github.io/kata/).
Toda especificación, plan, tarea y commit los cumple. Si uno resulta malo al implementarlo, se detiene
el trabajo y se propone el cambio con su motivo; no se cambia en silencio.

## 1. Un asiento tiene como máximo un titular vigente

Se garantiza en la base de datos con un `UPDATE` condicional atómico (libre, o bloqueo vencido),
nunca con lógica en memoria. Cero filas afectadas significa 409.

- Escenarios: C-1, C-2, C-4.
- Se verifica: X-1 contra Postgres real, 20 solicitudes simultáneas = un 200 y 19 409.

## 2. Hexagonal y módulos aislados

El dominio no depende de Prisma, HTTP ni SSE. Los módulos no se importan entre sí: hablan por puertos
y eventos.

- Escenario: M-1 (0 imports cruzados).
- Se verifica: regla de lint de fronteras (`pnpm boundaries`) en CI.

## 3. Los eventos salen de un outbox

El evento se escribe en la misma transacción que el cambio. Nada se publica por fuera del outbox.

- Escenarios: T-1, S-2.
- Se verifica: prueba de que un cambio revertido no deja evento.

## 4. `Idempotency-Key` obligatorio en `POST /bookings`

| Situación                             | Respuesta                         |
| ------------------------------------- | --------------------------------- |
| Clave nueva                           | 201 con el boleto                 |
| Misma clave y mismo pedido, terminado | la misma respuesta guardada (201) |
| Misma clave y mismo pedido, en curso  | 409                               |
| Misma clave, pedido distinto          | 422                               |
| Sin encabezado                        | 400                               |

- Escenario: C-3.
- Se verifica: una prueba por fila.

## 5. Tiempo real que sobrevive a la caída del canal

SSE con reconexión de espera creciente y, mientras el canal está caído, refresco cada 4 s, de modo
que el desfase quede por debajo de 5 s. Al volver se pide el estado completo.

- Escenarios: T-1, T-2, T-3, T-4.
- Se verifica: con el SSE cortado, la pantalla se actualiza en menos de 5 s.

## 6. Pruebas primero en las reglas de concurrencia

Sin una prueba en rojo no se escribe la implementación.

- Excepción única y declarada: el prototipo base (commit «Fase 0: prototipo actual como base») se
  escribió antes de estas especificaciones. Cada una de sus pruebas de concurrencia debe verse fallar
  al romper la regla que cubre antes de darse por válida. El código nuevo no tiene excepción.

## 7. Alcance mínimo

No se construye lo que el documento deja fuera: cobro real ni pasarela de pago, envío del boleto por
correo, microservicios, caché (Redis), varias aerolíneas, varias regiones ni multi-tenant. No se
agregan funciones, librerías ni capas que el documento no pida.

## Además

- No se guardan secretos en el repositorio; las variables van en `.env.example`.
- Un resultado solo se publica si se midió, con fecha y método, sin redondear a favor.
