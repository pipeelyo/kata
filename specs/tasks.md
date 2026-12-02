# Tareas

Una tarea, un commit: `T-xx: descripción`. En el backend, la prueba se ve **en rojo** antes de escribir
la implementación; en lo que ya trae el prototipo, se ve fallar rompiendo su regla. `[P]` = puede ir en
paralelo con las otras `[P]` del mismo bloque.

## 1. Base del monorepo

| ID   | Tarea                                                                        | Depende de | Prueba                                                       | [P] |
| ---- | ---------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------ | --- |
| T-01 | Postgres 17 con `pg_cron` para local y CI                                    |            | `CREATE EXTENSION pg_cron` funciona y un job de prueba corre |     |
| T-02 | Regla de fronteras estricta y adaptador de `flights` fuera de `reservations` |            | `pnpm boundaries` falla con el import actual y pasa después  | [P] |
| T-03 | Quitar del repositorio el `tsconfig.tsbuildinfo` versionado                  |            | `git ls-files` no lo lista                                   | [P] |

## 2. Shared, migraciones y semilla

| ID   | Tarea                                                                           | Depende de | Prueba                                     | [P] |
| ---- | ------------------------------------------------------------------------------- | ---------- | ------------------------------------------ | --- |
| T-04 | Revisar `shared/` contra `contracts/`                                           |            | `pnpm typecheck` en front y back           | [P] |
| T-05 | Semilla repetible: usuarios, vuelos en varios estados, tarifas y asientos 3 + 3 | T-01       | ejecutarla dos veces deja los mismos datos | [P] |

## 3. HU2 · Bloqueo de asiento (núcleo)

| ID   | Tarea                                                                      | Depende de | Prueba                                                                                      | [P] |
| ---- | -------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- | --- |
| T-06 | X-1: 20 solicitudes simultáneas sobre un asiento, repetidas en varios      | T-05       | un 200 y 19 409, 0 asientos con dos titulares; en rojo al quitar la condición del `UPDATE`  |     |
| T-07 | Un bloqueo por pasajero (índice único parcial y cambio atómico)            | T-06       | elegir otro libera el anterior; si el nuevo está tomado lo conserva; dos a la vez dejan uno |     |
| T-08 | Expiración con `pg_cron`, con evento y auditoría; retirar el job de la API | T-01, T-07 | un bloqueo vencido queda libre en ≤ 10 s, con una fila en outbox y otra en auditoría        |     |
| T-09 | Outbox: el evento nace y muere con la transacción                          | T-06       | un cambio revertido no deja evento                                                          | [P] |

## 4. HU3 · Confirmación

| ID   | Tarea                                                                               | Depende de | Prueba                                                            | [P] |
| ---- | ----------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------- | --- |
| T-10 | Idempotencia: 409 con la clave en curso                                             | T-06       | 201 repetido, 409 en curso, 422 distinto, 400 sin encabezado      |     |
| T-11 | Confirmar solo con bloqueo propio y vigente; código único; vuelo cancelado a la vez | T-06       | 409 con bloqueo vencido o ajeno; en rojo al quitar cada condición | [P] |
| T-12 | Limpieza de claves de más de 24 h con `pg_cron`                                     | T-01, T-10 | borra la vieja y conserva la reciente                             | [P] |

## 5. HU1 y HU4 (API)

| ID   | Tarea                                          | Depende de | Prueba                                                                                                  | [P] |
| ---- | ---------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- | --- |
| T-13 | HU1: búsqueda y cambio de estado con su evento | T-05       | filtra por origen, destino y fecha; solo `ADMIN` cambia estado; el stream entrega `FlightStatusChanged` | [P] |
| T-14 | HU4: ocupación                                 | T-07       | los tres conteos suman el total; un bloqueo vencido cuenta como disponible                              | [P] |

## 6. Frontend (diseños de `stitch_flight_booking_ux_prototype/`)

| ID   | Tarea                                                                                                                | Depende de | Prueba                                                          | [P] |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------- | --- |
| T-15 | Tokens (fondo blanco, `#d71920`, `#f7931e`, `#1f6fb5`), tipografías y componentes base; sin logo ni nombre del banco | T-04       | build; contraste AA; búsqueda del nombre sin resultados         |     |
| T-16 | Inicio de sesión, sin registro ni recuperación                                                                       | T-15       | entra y muestra el error de credenciales                        | [P] |
| T-17 | HU1: búsqueda con estado en vivo                                                                                     | T-13, T-15 | el reducer aplica `FlightStatusChanged`; revisión en navegador  | [P] |
| T-18 | HU2: mapa 3 + 3, temporizador, teclado y estados sin depender del color                                              | T-07, T-15 | el reducer aplica los eventos de asiento; revisión en navegador | [P] |
| T-19 | HU3: pago ficticio, boleto en pantalla y error 409                                                                   | T-10, T-15 | reintentar reutiliza la clave; revisión en navegador            | [P] |
| T-20 | HU4: dashboard en vivo                                                                                               | T-14, T-15 | el reducer ajusta conteos; revisión en navegador                | [P] |

## 7. Respaldo y experimentos

| ID   | Tarea                                           | Depende de | Prueba                                                                                 | [P] |
| ---- | ----------------------------------------------- | ---------- | -------------------------------------------------------------------------------------- | --- |
| T-21 | Respaldo con SSE cortado: reconexión y refresco | T-18       | la pantalla se actualiza en menos de 5 s; vuelve a «En vivo» y pide el estado completo |     |
| T-22 | X-1 medido y registrado                         | T-08, T-11 | resultado con fecha y método                                                           | [P] |
| T-23 | X-2 medido con dos instancias                   | T-21       | p95 de propagación y desfase máximo, con fecha y método                                | [P] |

## 8. Cierre

| ID   | Tarea                                                        | Depende de | Prueba                                                           | [P] |
| ---- | ------------------------------------------------------------ | ---------- | ---------------------------------------------------------------- | --- |
| T-24 | Un solo comando para levantar todo; README                   | T-08       | desde una copia limpia                                           |     |
| T-25 | `docs/architecture.md` con enlace a Pages y ADR al día       | T-23       | revisión                                                         | [P] |
| T-26 | `docs/ia.md`; se piden al autor los datos que falten         | T-23       | revisión                                                         | [P] |
| T-27 | Pages: secciones 8, 10, 12, 14 y portada (se pide el nombre) | T-23       | Playwright: sin errores de consola; pestañas y botones funcionan |     |

## Notas

- **Pages por hito:** tras HU2, HU3, HU1, HU4 y las pruebas se actualiza `presentacion/`. Publicar
  exige llevar el cambio a `main`; se pide autorización cada vez.
- **T-21:** con un intervalo exacto de 5 s, la latencia puede empujar el desfase por encima de 5 s. Si
  la medición lo confirma, se detiene la tarea y se propone el cambio.
- **T-23:** el documento pide X-2 en staging. Si no hay staging, se mide en local y se dice así.
- **X-3** (carga con k6 contra staging) no está en el alcance pedido; la sección 14 lo deja «Sin medir».
