-- Un pasajero tiene como máximo un asiento bloqueado. Prisma no expresa índices parciales.
-- Los bloqueos son temporales: se liberan antes de crear el índice por si hubiera repetidos.
UPDATE reservations.seats SET status = 'AVAILABLE', held_by = NULL, held_until = NULL
WHERE status = 'HELD';

CREATE UNIQUE INDEX seats_one_hold_per_user ON reservations.seats (held_by) WHERE status = 'HELD';
