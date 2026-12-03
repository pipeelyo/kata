import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../platform/auth/auth.types.js';
import { CurrentUser } from '../../../platform/auth/current-user.decorator.js';
import { Public } from '../../../platform/auth/public.decorator.js';
import { Roles } from '../../../platform/auth/roles.decorator.js';
import { unwrap } from '../../../platform/http/unwrap.js';
import { AdminSale } from '../application/admin-sale.js';
import { ConfirmBooking } from '../application/confirm-booking.js';
import { HoldSeat } from '../application/hold-seat.js';
import { GetOccupancy, GetSeatMap } from '../application/queries.js';
import { ReleaseSeat } from '../application/release-seats.js';
import { ConfirmBookingDto } from './reservations.dto.js';

@Controller()
export class ReservationsController {
  constructor(
    @Inject(HoldSeat) private readonly hold: HoldSeat,
    @Inject(ReleaseSeat) private readonly release: ReleaseSeat,
    @Inject(ConfirmBooking) private readonly confirm: ConfirmBooking,
    @Inject(GetSeatMap) private readonly seatMap: GetSeatMap,
    @Inject(GetOccupancy) private readonly occupancy: GetOccupancy,
    @Inject(AdminSale) private readonly sale: AdminSale,
  ) {}

  @Get('flights/:id/seats')
  seats(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.seatMap.execute(id, user.id);
  }

  /** Pública (espectador): solo conteos. */
  @Public()
  @Get('flights/:id/occupancy')
  counts(@Param('id', ParseUUIDPipe) id: string) {
    return this.occupancy.execute(id);
  }

  @HttpCode(200)
  @Post('seats/:id/hold')
  async holdSeat(
    @Param('id', ParseUUIDPipe) seatId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return unwrap(await this.hold.execute({ seatId, userId: user.id }));
  }

  @HttpCode(204)
  @Delete('seats/:id/hold')
  async releaseSeat(
    @Param('id', ParseUUIDPipe) seatId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    unwrap(await this.release.execute({ seatId, userId: user.id }));
  }

  /** Deja un asiento libre esperando pago, 5 minutos, sin asignarlo a un pasajero. */
  @Roles('ADMIN')
  @HttpCode(200)
  @Post('seats/:id/admin-hold')
  async forceHold(
    @Param('id', ParseUUIDPipe) seatId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return unwrap(await this.hold.execute({ seatId, userId: user.id, forAdmin: true }));
  }

  /** Libera el bloqueo de cualquier pasajero. No deshace ventas (ver admin-sale). */
  @Roles('ADMIN')
  @HttpCode(204)
  @Delete('seats/:id/admin-hold')
  async forceRelease(
    @Param('id', ParseUUIDPipe) seatId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    unwrap(await this.release.execute({ seatId, userId: user.id, anyHolder: true }));
  }

  /** Marca un asiento como vendido sin reserva ni pasajero. */
  @Roles('ADMIN')
  @HttpCode(204)
  @Post('seats/:id/admin-sale')
  async markSold(
    @Param('id', ParseUUIDPipe) seatId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    unwrap(await this.sale.execute({ seatId, userId: user.id, sold: true }));
  }

  /** Desbloquea una venta manual. La compra de un pasajero es permanente (409). */
  @Roles('ADMIN')
  @HttpCode(204)
  @Delete('seats/:id/admin-sale')
  async unmarkSold(
    @Param('id', ParseUUIDPipe) seatId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    unwrap(await this.sale.execute({ seatId, userId: user.id, sold: false }));
  }

  @Post('bookings')
  async book(
    @Body() dto: ConfirmBookingDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!key || key.length > 100) throw new BadRequestException('Falta el header Idempotency-Key');
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify([dto.passengers.map((p) => [p.seatId, p.passengerName]), dto.paymentToken]),
      )
      .digest('hex');
    return unwrap(
      await this.confirm.execute({
        userId: user.id,
        passengers: dto.passengers,
        paymentToken: dto.paymentToken,
        idempotencyKey: key,
        requestHash,
      }),
    );
  }
}
