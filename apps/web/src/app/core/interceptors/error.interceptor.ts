import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ApiErrorResponse } from '../models/contracts';
import { ToastService } from '../services/toast.service';

export function extractErrorMessage(err: unknown): { message: string; correlationId?: string } {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as Partial<ApiErrorResponse> | null;
    const rawMsg = body?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join(' ')
      : typeof rawMsg === 'string' && rawMsg.trim()
        ? rawMsg
        : err.status === 0
          ? 'Unable to reach the server. Verify the API is running.'
          : `Request failed (${err.status}).`;
    return { message, correlationId: body?.correlationId };
  }
  return { message: 'An unexpected error occurred.' };
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status >= 500) {
        const info = extractErrorMessage(err);
        toast.error(info.message, info.correlationId);
      }
      return throwError(() => err);
    }),
  );
};
