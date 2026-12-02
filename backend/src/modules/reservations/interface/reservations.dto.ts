import { IsIn, IsString, IsUUID, Length } from 'class-validator';

export class ConfirmBookingDto {
  @IsUUID()
  seatId!: string;

  @IsString()
  @Length(2, 80)
  passengerName!: string;

  @IsIn(['tok_ok', 'tok_declined'])
  paymentToken!: string;
}
