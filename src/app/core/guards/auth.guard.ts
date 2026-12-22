import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from '../services/session.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (session.isLoggedIn) {
    return true;
  }
  const returnUrl = state.url && state.url !== '/login' ? state.url : undefined;
  return returnUrl
    ? router.createUrlTree(['/login'], { queryParams: { returnUrl } })
    : router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = (route) => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (route.queryParamMap.get('reason') === 'session_expired') {
    return true;
  }
  if (session.isLoggedIn) {
    return router.createUrlTree(['/exams']);
  }
  return true;
};
