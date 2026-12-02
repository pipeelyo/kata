// API pública del módulo: nada más se importa desde fuera.
export { FlightsModule } from './flights.module.js';
export { FLIGHT_REPOSITORY, type FlightRepository } from './application/ports.js';
export { isSellable } from './domain/flight.js';
