import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
/** Por defecto todo exige sesión; esto abre una ruta. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
