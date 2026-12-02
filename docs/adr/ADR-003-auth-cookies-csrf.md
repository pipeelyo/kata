# ADR-003: Autenticación: Supabase Auth detrás de Nest con cookies httpOnly y CSRF

**Estado:** aceptada

## Contexto

El front necesita sesión sin exponer tokens a JavaScript (XSS) y sin acoplarse al SDK de Supabase.

## Decisión

Nest expone `/auth/register` (público, 5 por minuto), `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me` y `/auth/csrf`, y usa Supabase Auth como proveedor tras un puerto (`AuthProvider`). Los tokens viajan solo en cookies `httpOnly` + `Secure` + `SameSite` (con prefijo `__Host-` cuando son Secure); el JS nunca los ve. Los POST exigen un token CSRF firmado en doble envío (cookie + cabecera `X-CSRF-Token`). El JWT se verifica con `jose` (`createRemoteJWKSet`, solo algoritmos asimétricos, sin JWE). Los roles no salen del JWT: se resuelven desde `identity.profiles` mediante un puerto. El acceso es denegado por defecto (guard global; `@Public()` para excepciones).

## Consecuencias

- Robusto frente a robo de tokens por XSS; cambiar de proveedor de identidad toca un solo adaptador.
- Las cookies exigen que front y API compartan sitio: se sirven desde el mismo origen (ADR-010) con `SameSite=lax`. `SameSite=none` no basta: Safari bloquea las cookies de terceros.
- El front debe pedir el token CSRF antes de escribir (ya resuelto en `frontend`).

## Se revisa cuando

Se necesite login social/SSO con redirecciones, acceso desde apps móviles nativas, o front y API no puedan compartir sitio.
