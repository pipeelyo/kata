# 001 · Búsqueda de vuelos con estado en vivo (HU1)

## Qué y por qué

Un pasajero busca por origen, destino y fecha y ve los vuelos con sus horarios, tarifas y estado
(programado, retrasado, cancelado o agotado). Si el estado cambia mientras mira la lista, la ve
actualizada sin recargar, para no elegir un vuelo que ya no se vende.

## Escenarios

1. **Dado** vuelos para una ruta y fecha, **cuando** el pasajero busca, **entonces** ve cada vuelo con
   horario, tarifa y estado.
2. **Dado** una lista visible, **cuando** un vuelo pasa a retrasado, **entonces** la lista lo muestra sin
   recargar.
3. **Dado** una lista visible, **cuando** un vuelo se cancela o se agota, **entonces** se marca y deja de
   poder elegirse.

## Casos límite

- Cada vuelo a la venta muestra cuántas sillas quedan, en vivo (añadido el 2026-12-02).
- Sin sesión se puede buscar; al elegir un vuelo se pide iniciar sesión y luego se llega a sus asientos.
- No hay vuelos: se dice claramente, no es un error.
- SSE caído: la lista se refresca cada 4 s y, al volver el canal, se pide completa.
- El vuelo cambia justo cuando el pasajero lo elige: no puede bloquear asientos en él.

## Criterios de éxito

| Escenario | Medida                                              |
| --------- | --------------------------------------------------- |
| R-1       | p95 de la búsqueda ≤ 150 ms con ~60 solicitudes/s   |
| T-3       | el cambio de estado se ve en ≤ 1 s (meta propuesta) |
| T-2       | con el canal caído, desfase ≤ 5 s                   |

## Aclaraciones resueltas (2 de diciembre de 2026)

- Las 100.000 transacciones son **por día**, no por segundo.
