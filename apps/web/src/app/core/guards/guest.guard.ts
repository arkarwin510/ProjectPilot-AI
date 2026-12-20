import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const ok = await auth.ensureInitialized();
  if (!ok) return true;
  return router.createUrlTree([auth.organizations().length > 0 ? '/overview' : '/onboarding']);
};
