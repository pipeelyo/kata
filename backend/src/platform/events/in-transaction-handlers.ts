import { Injectable } from '@nestjs/common';
import type { DomainEvent } from '../../shared-kernel/index.js';

export interface InTransactionContext {
  requestId: string | null;
}
export type InTransactionHandler = (event: DomainEvent, ctx: InTransactionContext) => Promise<void>;

/**
 * Handlers que corren DENTRO de la transacción del cambio (p. ej. la auditoría). Si uno falla, se
 * revierte todo: no puede haber cambio sin su registro de auditoría. Los módulos se registran aquí
 * en su arranque; así platform no importa a ningún módulo.
 */
@Injectable()
export class InTransactionHandlers {
  readonly list: InTransactionHandler[] = [];

  add(handler: InTransactionHandler): void {
    this.list.push(handler);
  }
}
