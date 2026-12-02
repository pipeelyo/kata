import { randomBytes } from 'node:crypto';

/** ID de entidad tipado: evita mezclar el ID de un agregado con el de otro. */
export type Id<Brand extends string> = string & { readonly __brand: Brand };

/** UUID v7 (RFC 9562): ordenable por tiempo, bueno para índices de Postgres. */
export function uuidv7(now: number = Date.now()): string {
  const b = randomBytes(16);
  b.writeUIntBE(now, 0, 6);
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const newId = <Brand extends string>(): Id<Brand> => uuidv7() as Id<Brand>;
