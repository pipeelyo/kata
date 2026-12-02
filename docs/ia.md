# Uso de IA

Parte de la tabla de la sección 12 del [documento de arquitectura](https://pipeelyo.github.io/kata/), donde están los prompts.

## Registro

| Herramienta   | Para qué se usó                                                  | Qué se aceptó                                                   | Qué se corrigió                                                      |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------- |
| Claude        | Arquitectura, diagramas y documento de diseño                    | Monolito modular, SSE con refresco de respaldo, bloqueo atómico | Nada antes de programar; los cambios salieron al implementar (abajo) |
| Google Stitch | Diseño de pantallas (Prompt 1)                                   | El diseño tal como salió                                        | Nada en el diseño; al programarlo hubo diferencias (abajo)           |
| Claude Code   | Base del repositorio: plataforma, CI/CD y despliegue (con React) | La base tal como salió                                          | Nada por parte del autor                                             |
| Claude Code   | Especificaciones, backend, front Angular, pruebas y mediciones   | Las fases 0 a 5, aprobadas una a una                            | Decisiones del autor y errores detectados (abajo)                    |

## Cómo se trabajó

Desarrollo guiado por especificaciones: constitución → especificaciones → plan y contratos → tareas → implementación (un commit por tarea). La IA se detenía al final de cada fase y esperaba aprobación; ante dudas o contradicciones preguntaba. El prototipo base (commit «Fase 0») se escribió antes de las especificaciones: es la única excepción a «prueba primero» y se declara en la [constitución](../specs/constitution.md).

## Decisiones que tomó el autor cuando la IA preguntó

- Usar el prototipo ya generado como punto de partida en lugar de rehacerlo.
- Boleto solo en pantalla, sin PDF.
- 100.000 transacciones por día.
- Un solo asiento bloqueado por pasajero, forzado por la API.
- Dashboard visible para cualquier usuario con sesión (el 2026-12-02 el autor lo abrió, junto con la búsqueda, a visitantes sin sesión); sin registro ni recuperación de contraseña (el Prompt 1 pedía registro). El 2026-12-02 el autor pidió añadir el registro para presentarlo, y una pantalla de administración para cambiar estados, liberar o retener sillas, y marcarlas como vendidas (venta manual reversible; la compra de un pasajero sigue siendo permanente).
- Estado del vuelo cambiado por un endpoint de administrador, también «agotado».
- Expiración con `pg_cron`, como decía el documento (el prototipo usaba un job en la API).
- Conservar las tablas y corregir después el diagrama de datos.
- Refrescar cada 4 s en vez de 5 s con el canal caído.

## Errores de la IA y cómo se detectaron

| Error                                                                       | Cómo se detectó                      |
| --------------------------------------------------------------------------- | ------------------------------------ |
| La migración generada incluía el aviso del CLI de Prisma y no se aplicaba   | Pruebas                              |
| Ids de ejemplo sin forma de UUID: el mapa de asientos respondía 400         | Pruebas                              |
| Una prueba del seed borraba todas las filas y bloqueaba pruebas en paralelo | Pruebas                              |
| Dos errores de lint llegaron a un commit                                    | `pnpm lint`                          |
| Un cambio dejó inválido el YAML de CI                                       | Revisión con Prettier antes del push |
| CI aplicaba migraciones pero no el seed que las pruebas necesitan           | Revisión y ensayo con base vacía     |
| La instancia no terminaba de apagarse con un canal SSE abierto              | Experimento X-2                      |
| El mapa de asientos se desbordaba en 375 px                                 | Revisión en navegador                |
| Una primera medición del respaldo no cortaba el canal y se descartó         | No hubo ningún refresco              |

## Diferencias entre el diseño de Stitch y lo programado

- Sin nombre ni logo del banco; se usan los colores pedidos.
- Dashboard por vuelo y no agregado de varios: ni el documento ni los contratos tienen ese dato.
- Sin registro (añadido el 2026-12-02) ni recuperación de contraseña.
- La tarjeta de prueba es de solo lectura y no se envía; el resultado del pago se elige.

## Diferencias entre el documento y lo implementado

En [architecture.md](architecture.md#diferencias-con-el-documento). Durante el prototipo base se habían cambiado además las rutas a `/seats/:id/hold` y `/bookings`, y se hizo la clave de idempotencia única por usuario.

## Qué no se verificó

La imagen Docker de la API y CI en GitHub con estos cambios, Supabase, el despliegue en Cloud Run y la carga (X-3).
