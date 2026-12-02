// Une dos módulos sin que se conozcan: el puerto es de reservations y los datos son de flights.
import { Global, Inject, Injectable, Module } from '@nestjs/common';
import {
  FLIGHT_REPOSITORY,
  type FlightRepository,
  FlightsModule,
  isSellable,
} from '../modules/flights/index.js';
import { FLIGHT_GATE, type FlightGate } from '../modules/reservations/index.js';

/** Comparte la transacción en curso: el vuelo queda bloqueado (FOR SHARE) hasta que termine. */
@Injectable()
export class FlightsModuleGate implements FlightGate {
  constructor(@Inject(FLIGHT_REPOSITORY) private readonly flights: FlightRepository) {}

  async lockForSale(flightId: string) {
    const f = await this.flights.lockForShare(flightId);
    return f && { sellable: isSellable(f.status), price: f.price, currency: f.currency };
  }
}

@Global()
@Module({
  imports: [FlightsModule],
  providers: [{ provide: FLIGHT_GATE, useClass: FlightsModuleGate }],
  exports: [FLIGHT_GATE],
})
export class FlightGateModule {}
