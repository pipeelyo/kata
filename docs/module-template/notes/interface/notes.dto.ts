import { IsString } from 'class-validator';

export class CreateNoteDto {
  // El largo lo valida el dominio; aquí solo el tipo (la entrada se valida en el borde).
  @IsString()
  title!: string;
}
