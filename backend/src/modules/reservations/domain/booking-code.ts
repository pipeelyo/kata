// Sin 0/O ni 1/I para que el código se pueda dictar. 32 símbolos: byte % 32 no sesga.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Factory del código de reserva. La unicidad la garantiza la restricción UNIQUE de la base. */
export const bookingCode = (random: Uint8Array): string =>
  Array.from(random.slice(0, 8), (b) => ALPHABET[b % ALPHABET.length]).join('');
