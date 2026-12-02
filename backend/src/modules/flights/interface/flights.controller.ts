import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../platform/auth/auth.types.js';
import { CurrentUser } from '../../../platform/auth/current-user.decorator.js';
import { Public } from '../../../platform/auth/public.decorator.js';
import { Roles } from '../../../platform/auth/roles.decorator.js';
import { unwrap } from '../../../platform/http/unwrap.js';
import { ChangeFlightStatus, SearchFlights } from '../application/use-cases.js';
import { ChangeFlightStatusDto, SearchFlightsDto } from './flights.dto.js';

@Controller('flights')
export class FlightsController {
  constructor(
    @Inject(SearchFlights) private readonly searchFlights: SearchFlights,
    @Inject(ChangeFlightStatus) private readonly changeStatus: ChangeFlightStatus,
  ) {}

  /** Pública: quien no tiene sesión consulta el catálogo. */
  @Public()
  @Get()
  search(@Query() query: SearchFlightsDto) {
    return this.searchFlights.execute({
      origin: query.origin.toUpperCase(),
      destination: query.destination.toUpperCase(),
      date: query.date,
    });
  }

  @Roles('ADMIN')
  @Patch(':id/status')
  async status(
    @Param('id', ParseUUIDPipe) flightId: string,
    @Body() dto: ChangeFlightStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return unwrap(
      await this.changeStatus.execute({ flightId, status: dto.status, actorId: user.id }),
    );
  }
}
