# ADR-006: Auditoría inmutable escrita en la misma transacción

**Estado:** aceptada

## Contexto

Un registro de auditoría que se puede editar o que puede perder eventos no sirve como evidencia.

## Decisión

`audit.events` es append-only: el rol de la app solo tiene `SELECT`/`INSERT`, y un trigger bloquea `UPDATE`, `DELETE` y `TRUNCATE` aunque alguien amplíe permisos. Cada evento guarda quién, qué, cuándo, antes/después y `request_id`. Se escribe desde un manejador **dentro de la misma transacción** que el cambio de negocio (a través de eventos de dominio): o ocurren ambos o ninguno. Los snapshots no contienen datos personales, porque el log no se puede borrar.

## Consecuencias

- Garantía real de que todo cambio auditado queda registrado y no se altera.
- Cada escritura de negocio paga un INSERT extra en su transacción.
- Atender un borrado por derecho al olvido exige no haber guardado datos personales en el log (por eso se excluyen).
- La promoción manual del primer ADMIN por SQL no genera evento.

## Se revisa cuando

Un requisito legal o de volumen exija particionado, retención o exportación del log a un almacén externo inmutable.
