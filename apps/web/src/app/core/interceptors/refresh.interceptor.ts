import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, shareReplay, switchMap, throwError, Observable } from 'rxjs';
import { AuthResponseDto } from '../models/contracts';
import { AuthService } from '../services/auth.service';

let inflightRefresh$: Observable<AuthResponseDto> | null = null;

const SKIP_REFRESH_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
  '/api/v1/auth/logout',
  '/api/v1/auth/password-reset',
];

export const refreshInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const shouldSkip = SKIP_REFRESH_PATHS.some((p) => req.url.startsWith(p));
  if (shouldSkip || !req.url.startsWith('/api/')) {
    return next(req);
  }

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }

      if (!inflightRefresh$) {
        inflightRefresh$ = auth.refreshSession().pipe(
          shareReplay(1),
          finalize(() => {
            inflightRefresh$ = null;
          }),
        );
      }

      return inflightRefresh$.pipe(
        switchMap((res) =>
          next(
            req.clone({
              headers: req.headers.set('Authorization', `Bearer ${res.accessToken}`),
              withCredentials: true,
            }),
          ),
        ),
        catchError((refreshErr) => {
          auth.clearAuthState();
          void router.navigate(['/login']);
          return throwError(() => refreshErr);
        }),
      );
    }),
  );
};
