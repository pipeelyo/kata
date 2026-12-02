import { IsIn, IsString, Length, Matches } from 'class-validator';
import { FLIGHT_STATUSES, type FlightStatus } from '../domain/flight.js';

export class SearchFlightsDto {
  @IsString()
  @Length(3, 3)
  origin!: string;

  @IsString()
  @Length(3, 3)
  destination!: string;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  date!: string;
}

export class ChangeFlightStatusDto {
  @IsIn(FLIGHT_STATUSES)
  status!: FlightStatus;
}
