# Uso de IA

## 1. Herramientas utilizadas

La arquitectura y el diseño de cómo debía funcionar la aplicación los definió el autor, sin IA.

| Herramienta   | Modelo o versión                                     | Para qué                                                                              | Qué se aceptó                  |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------ |
| Google Stitch | Versión no registrada                                | Diseño inicial de las pantallas (Prompt 1)                                            | El diseño tal como salió       |
| Claude Code   | Claude Sonnet 5.5 (la mayor parte) y Claude Opus 5.5 | Base del repositorio, especificaciones, backend, front, pruebas, mediciones y ajustes | Las fases, aprobadas una a una |

## 2. Prompts y casos de uso

Los prompts largos completos están en la sección 12 del [documento de arquitectura](https://pipeelyo.github.io/kata/).

**Diseño de la interfaz** (extracto del Prompt 1):

> Actúa como diseñador UX/UI senior. Diseña la interfaz de una aplicación web de reservas de vuelos en tiempo real […] Los estados de los asientos no dependen solo del color: usa también ícono o patrón y texto alternativo.

**Generación de código y pruebas** (extracto del Prompt 2):

> Bloqueo temporal de asiento por 5 minutos con una sola sentencia condicional: UPDATE ... WHERE estado = libre OR (estado = bloqueado AND vencido). Si no afecta filas, responde 409. […] Una prueba de concurrencia: 20 solicitudes simultáneas sobre el mismo asiento deben dar exactamente un 200 y 19 respuestas 409.

**Construir la aplicación desde el documento** (Prompt 3, extracto; fases 0 a 7 con aprobación entre ellas):

> Eres un ingeniero full stack senior y vas a trabajar con desarrollo guiado por especificaciones (spec-driven development). La fuente de verdad es el documento de arquitectura […] Una fase a la vez. Al terminar cada una, muestra un resumen de 10 líneas como máximo, haz un commit y ESPERA mi aprobación. […] Si algo del documento se contradice o falta, pregúntame; no inventes.

> No agregues funciones, librerías ni capas que el documento no pida.

**Pruebas y ajustes** (mensajes del autor, tal como los escribió):

- «como van las pruebas unitarias necesito que queden tambein superiores al 90%»
- «seguro el SSE es la mejor solucion no es mejor un socket?»
- «si entonces que los usarios que no esten logueados puedan ver el menu de vuelos y que si le dan click ahi si lo mande al login para ingresar a escoger la silla»

## Cómo se trabajó

Desarrollo guiado por especificaciones: constitución → especificaciones → plan y contratos → tareas → implementación (un commit por tarea). La IA se detenía al final de cada fase y esperaba aprobación; ante dudas o contradicciones preguntaba. El prototipo base (commit «Fase 0») se escribió antes de las especificaciones: es la única excepción a «prueba primero» y se declara en la [constitución](../specs/constitution.md).

## Decisiones que tomó el autor cuando la IA preguntó

- Usar el prototipo ya generado como punto de partida en lugar de rehacerlo.
- Boleto solo en pantalla, sin PDF.
- 100.000 transacciones por día.
- Un solo asiento bloqueado por pasajero, forzado por la API. El 2026-12-03 el autor lo cambió: hasta 6 asientos de un vuelo por compra, con un nombre por asiento.
- Dashboard visible para cualquier usuario con sesión (el 2026-12-02 el autor lo abrió, junto con la búsqueda, a visitantes sin sesión); sin registro ni recuperación de contraseña (el Prompt 1 pedía registro). El 2026-12-02 el autor pidió añadir el registro para presentarlo, y una pantalla de administración para cambiar estados, liberar o retener sillas, y marcarlas como vendidas (venta manual reversible; la compra de un pasajero sigue siendo permanente).
- Estado del vuelo cambiado por un endpoint de administrador, también «agotado».
- Expiración con `pg_cron`, como decía el documento (el prototipo usaba un job en la API).
- Conservar las tablas y corregir después el diagrama de datos.
- Refrescar cada 4 s en vez de 5 s con el canal caído.

## 3. Refactorización y criterio propio

### Detectados por el autor al probar la aplicación

| Qué estaba mal o incompleto                                   | Qué pidió el autor y cómo quedó                                                                                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Al entrar no se veía ningún vuelo                             | La búsqueda por defecto se lanza al abrir la pantalla                                                                                                   |
| En producción, un usuario no veía el asiento que otro marcaba | Se insistió en el fallo y se cuestionó SSE; la causa era una revisión anterior que consumía el outbox, y se repartieron los eventos con `LISTEN/NOTIFY` |
| Sin conexión aparecía «Failed to fetch», en inglés            | Mensaje en español                                                                                                                                      |
| Cambiar estados y sillas solo se podía por comandos           | Pantalla «Administrar vuelos», con venta manual reversible                                                                                              |
| Para ver vuelos y ocupación había que iniciar sesión          | Lectura pública; elegir asiento sigue exigiendo sesión                                                                                                  |
| Había datos para pocas ciudades y no había registro           | Vuelos entre seis ciudades y pantalla de registro                                                                                                       |

### Detectados por pruebas y revisiones de la propia IA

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

## 4. Impacto

- **Tiempo con IA:** una noche y un día.
- **Estimado por el autor haciéndolo solo:** unos 5 días.
- **Donde más aportó:** en el desarrollo (la implementación). La arquitectura y el diseño de la aplicación fueron del autor.

## Diferencias entre el diseño de Stitch y lo programado

- Sin nombre ni logo del banco; se usan los colores pedidos.
- Dashboard por vuelo y no agregado de varios: ni el documento ni los contratos tienen ese dato.
- Sin registro (añadido el 2026-12-02) ni recuperación de contraseña.
- La tarjeta de prueba es de solo lectura y no se envía; el resultado del pago se elige.

## Diferencias entre el documento y lo implementado

En [architecture.md](architecture.md#diferencias-con-el-documento). Durante el prototipo base se habían cambiado además las rutas a `/seats/:id/hold` y `/bookings`, y se hizo la clave de idempotencia única por usuario.

## Qué no se verificó

La carga (X-3) en un entorno desplegado y la restauración ante una caída real de Supabase.
