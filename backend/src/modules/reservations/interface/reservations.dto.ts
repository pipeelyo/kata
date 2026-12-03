import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';
import { MAX_SEATS_PER_PURCHASE } from '../domain/seat.js';

export class PassengerDto {
  @IsUUID()
  seatId!: string;

  @IsString()
  @Length(2, 80)
  passengerName!: string;
}

export class ConfirmBookingDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SEATS_PER_PURCHASE)
  @ArrayUnique((p: PassengerDto) => p?.seatId)
  @ValidateNested({ each: true })
  @Type(() => PassengerDto)
  passengers!: PassengerDto[];

  @IsIn(['tok_ok', 'tok_declined'])
  paymentToken!: string;
}
