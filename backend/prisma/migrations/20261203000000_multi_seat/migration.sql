-- Hasta 6 asientos por compra. El tope lo hace cumplir la API con un candado por pasajero
-- (un índice no sabe contar), así que se retira el índice de «un bloqueo por pasajero».
DROP INDEX reservations.seats_one_hold_per_user;
CREATE INDEX seats_held_by_idx ON reservations.seats (held_by) WHERE status = 'HELD';

-- Una compra deja una reserva por asiento, todas con la misma clave de idempotencia.
DROP INDEX reservations.bookings_user_id_idempotency_key_key;
CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_seat_id_key"
  ON reservations.bookings (user_id, idempotency_key, seat_id);
