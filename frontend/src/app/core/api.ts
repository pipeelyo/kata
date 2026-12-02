import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CsrfResponse } from '@repo/contracts';
import { catchError, map, Observable, shareReplay, switchMap, throwError } from 'rxjs';

/** Lo inyecta el build: `--define API_URL="'https://…'"`. */
declare const API_URL: string;
export const apiUrl = (path: string) => `${API_URL}${path}`;

let csrf$: Observable<string> | null = null;
const csrfToken = (http: HttpClient) =>
  (csrf$ ??= http.get<CsrfResponse>(apiUrl('/auth/csrf')).pipe(
    map((r) => r.csrfToken),
    shareReplay(1),
  ));

/**
 * Las sesiones viajan en cookies httpOnly: aquí solo se piden credenciales, se agrega el token CSRF
 * y se renueva la sesión una vez ante un 401. El JS nunca ve los tokens.
 */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const http = inject(HttpClient);
  const base = req.clone({ withCredentials: true });
  const safe = req.method === 'GET';
  const send = () =>
    safe
      ? next(base)
      : csrfToken(http).pipe(
          switchMap((token) => next(base.clone({ setHeaders: { 'X-CSRF-Token': token } }))),
        );

  return send().pipe(
    catchError((e: HttpErrorResponse) => {
      if (e.status === 403 && !safe) {
        csrf$ = null; // token CSRF caducado
        return send();
      }
      if (e.status === 401 && !req.url.includes('/auth/')) {
        return http.post(apiUrl('/auth/refresh'), {}).pipe(switchMap(send));
      }
      return throwError(() => e);
    }),
  );
};

const OFFLINE = 'No hay conexión con el servidor';
export const errorMessage = (e: unknown): string => {
  const { status, error } = e as HttpErrorResponse;
  // Con status 0 el «message» es el del navegador («Failed to fetch»), en inglés.
  return status === 0 ? OFFLINE : (error?.message ?? OFFLINE);
};
