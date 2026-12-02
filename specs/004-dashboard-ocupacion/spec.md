# 004 · Dashboard de ocupación en vivo (HU4)

## Qué y por qué

Un administrador o un espectador, con o sin sesión, ve cuántos asientos de un vuelo están disponibles, bloqueados y
ocupados, y los números cambian solos. Sirve para seguir la venta sin recargar.

## Escenarios

1. **Dado** un vuelo, **cuando** abre su dashboard, **entonces** ve disponibles, bloqueados y ocupados,
   que suman el total de asientos.
2. **Dado** el dashboard abierto, **cuando** alguien bloquea, **entonces** baja disponibles y sube
   bloqueados.
3. **Dado** el dashboard abierto, **cuando** un bloqueo se libera o vence, **entonces** baja bloqueados y
   sube disponibles.
4. **Dado** el dashboard abierto, **cuando** se confirma una reserva, **entonces** baja bloqueados y sube
   ocupados.

## Casos límite

- Bloqueo vencido y aún sin limpiar: cuenta como disponible.
- SSE caído: refresco cada 4 s y, al volver, conteos completos del servidor.
- Eventos perdidos o repetidos: los conteos terminan coincidiendo con el servidor.

## Criterios de éxito

| Escenario | Medida                                     |
| --------- | ------------------------------------------ |
| T-4       | el cambio se ve en ≤ 1 s (meta propuesta)  |
| T-2       | con el canal caído, desfase ≤ 5 s          |
| R-1       | p95 de la lectura ≤ 150 ms                 |
| C-1       | ocupados nunca supera el total de asientos |

## Aclaraciones resueltas (2 de diciembre de 2026)

- Lo ve **cualquiera, también sin sesión** (cambio del 2026-12-02; antes exigía sesión).
