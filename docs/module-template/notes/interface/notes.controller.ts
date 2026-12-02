import { Body, Controller, Inject, Post } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../platform/auth/auth.types.js';
import { CurrentUser } from '../../../platform/auth/current-user.decorator.js';
import { unwrap } from '../../../platform/http/unwrap.js';
import { NOTES_USE_CASES, type NotesUseCases } from '../notes.tokens.js';
import { CreateNoteDto } from './notes.dto.js';

// Sin @Public(): el acceso está denegado por defecto. Para restringir por rol, usa @Roles('ADMIN').
@Controller('notes')
export class NotesController {
  constructor(@Inject(NOTES_USE_CASES) private readonly uc: NotesUseCases) {}

  @Post()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateNoteDto) {
    return unwrap(await this.uc.create.execute({ ownerId: user.id, title: dto.title }));
  }
}
