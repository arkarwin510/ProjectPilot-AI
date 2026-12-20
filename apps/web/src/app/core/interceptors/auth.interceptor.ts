import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.accessToken();
  const orgId = auth.activeOrgId();

  if (!req.url.startsWith('/api/')) {
    return next(req);
  }

  let headers = req.headers;
  if (token && !headers.has('Authorization')) {
    headers = headers.set('Authorization', `Bearer ${token}`);
  }
  if (orgId && !headers.has('X-Organization-Id')) {
    headers = headers.set('X-Organization-Id', orgId);
  }

  return next(req.clone({ headers, withCredentials: true }));
};
