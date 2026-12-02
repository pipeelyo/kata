import { SetMetadata } from '@nestjs/common';

export const SKIP_CSRF = 'skipCsrf';
/** Solo para clientes que no usan cookies (p. ej. webhooks firmados). */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF, true);
