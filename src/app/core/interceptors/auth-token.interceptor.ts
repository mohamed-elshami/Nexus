import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../features/auth/services/auth.service';

/** Attaches the signed-in user's token header to requests sent to the Nexus API. */
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  const token = inject(AuthService).token();
  const targetsApi =
    request.url.startsWith(environment.apiUrl) || request.url.startsWith('/api/');

  if (!token || !targetsApi || request.headers.has('token')) {
    return next(request);
  }

  return next(request.clone({ setHeaders: { token } }));
};
