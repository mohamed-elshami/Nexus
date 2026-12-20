import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { Subject, catchError, finalize, map, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { API_ENDPOINTS } from '../../../core/constants/api-endpoints';
import { AuthService } from '../../auth/services/auth.service';
import {
  Address,
  AddressMutationResponse,
  AddressPayload,
  AddressesResponse,
} from '../models/address.model';
import {
  UpdateLoggedUserPasswordPayload,
  UpdateLoggedUserPasswordResponse,
  UpdateLoggedUserPayload,
  UpdateLoggedUserResponse,
  User,
  UserResponse,
} from '../models/user.model';

const USER_COOKIE = 'user';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(AuthService);

  private readonly changePasswordUrl = `${environment.apiUrl}${API_ENDPOINTS.users.changePassword}`;
  private readonly updateProfileUrl = `${environment.apiUrl}${API_ENDPOINTS.users.updateMyProfile}`;
  private readonly addressesUrl = `${environment.apiUrl}${API_ENDPOINTS.users.addresses}`;

  private readonly _user = signal<User | null>(null);
  private readonly _addresses = signal<Address[]>([]);
  private readonly _loading = signal(false);
  private readonly _addressesLoading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _errorField = signal<string | null>(null);
  private readonly _message = signal<string | null>(null);
  private readonly _profilePending = signal<'profile' | 'password' | 'address' | null>(null);
  private readonly _statusScope = signal<'profile' | 'password' | 'address' | null>(null);

  readonly user = this._user.asReadonly();
  readonly addresses = this._addresses.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly addressesLoading = this._addressesLoading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly errorField = this._errorField.asReadonly();
  readonly message = this._message.asReadonly();
  readonly profilePending = this._profilePending.asReadonly();
  readonly statusScope = this._statusScope.asReadonly();

  private readonly changePasswordRequest$ = new Subject<UpdateLoggedUserPasswordPayload>();
  private readonly updateProfileRequest$ = new Subject<UpdateLoggedUserPayload>();
  private readonly meRequest$ = new Subject<string>();
  private readonly addressesRequest$ = new Subject<void>();
  private readonly addAddressRequest$ = new Subject<AddressPayload>();
  private readonly updateAddressRequest$ = new Subject<{ id: string; payload: AddressPayload }>();
  private readonly removeAddressRequest$ = new Subject<string>();

  private changePasswordRequestId = 0;
  private updateProfileRequestId = 0;
  private meRequestId = 0;
  private addressesRequestId = 0;
  private addAddressRequestId = 0;
  private updateAddressRequestId = 0;
  private removeAddressRequestId = 0;

  constructor() {
    this.deleteCookie(USER_COOKIE);
    this.bindChangePassword();
    this.bindUpdateProfile();
    this.bindMe();
    this.bindAddresses();
    this.bindAddAddress();
    this.bindUpdateAddress();
    this.bindRemoveAddress();
    this.authService.sessionUserId.subscribe((id) => {
      if (!id) {
        this.meRequestId++;
        this.addressesRequestId++;
        this._user.set(null);
        this._addresses.set([]);
        return;
      }
      this.getMe(id);
      this.getAddresses();
    });

    // On a full page load the user id can be read from the saved token,
    // so the profile does not depend on the token verification response.
    const restoredId = this.userIdFromToken();
    if (restoredId && !this._user()) {
      this.getMe(restoredId);
    }
  }

  loadCurrentUser(): void {
    if (this._user()) {
      return;
    }
    const id = this.userIdFromToken();
    if (id) {
      this.getMe(id);
    }
  }

  private userIdFromToken(): string | null {
    const token = this.authService.token();
    const payload = token?.split('.')[1];
    if (!payload || !isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))) as {
        id?: string;
      };
      return decoded.id ?? null;
    } catch {
      return null;
    }
  }

  getMe(id: string): void {
    if (!id) {
      return;
    }
    this.meRequest$.next(id);
  }

  getAddresses(): void {
    if (!this.authService.token()) {
      return;
    }
    this.addressesRequest$.next();
  }

  updateLoggedUser(payload: UpdateLoggedUserPayload): void {
    this.updateProfileRequest$.next(payload);
  }

  updateLoggedUserPassword(payload: UpdateLoggedUserPasswordPayload): void {
    this.changePasswordRequest$.next(payload);
  }

  addAddress(payload: AddressPayload): void {
    this.addAddressRequest$.next(payload);
  }

  updateAddress(id: string, payload: AddressPayload): void {
    this.updateAddressRequest$.next({ id, payload });
  }

  removeAddress(id: string): void {
    this.removeAddressRequest$.next(id);
  }

  clearStatus(): void {
    this.changePasswordRequestId++;
    this.updateProfileRequestId++;
    this.addAddressRequestId++;
    this.updateAddressRequestId++;
    this.removeAddressRequestId++;
    this._loading.set(false);
    this._error.set(null);
    this._errorField.set(null);
    this._message.set(null);
    this._profilePending.set(null);
    this._statusScope.set(null);
  }

  private bindMe(): void {
    this.meRequest$
      .pipe(
        switchMap((id) => {
          const requestId = ++this.meRequestId;

          return this.http
            .get<UserResponse>(`${environment.apiUrl}${API_ENDPOINTS.users.me(id)}`, {
              headers: this.authHeaders(),
            })
            .pipe(
              map((response) => ({ response, requestId })),
              catchError(() => of({ response: null, requestId })),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.meRequestId) {
          return;
        }
        this._user.set(result.response?.data ?? null);
      });
  }

  private bindAddresses(): void {
    this.addressesRequest$
      .pipe(
        switchMap(() => {
          const requestId = ++this.addressesRequestId;
          this._addressesLoading.set(true);

          return this.http
            .get<AddressesResponse>(this.addressesUrl, {
              headers: this.authHeaders(),
            })
            .pipe(
              map((response) => ({ response, requestId })),
              catchError(() => of({ response: null, requestId })),
              finalize(() => {
                if (requestId === this.addressesRequestId) {
                  this._addressesLoading.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.addressesRequestId) {
          return;
        }
        this._addresses.set(result.response?.data ?? []);
      });
  }

  private bindUpdateProfile(): void {
    this.updateProfileRequest$
      .pipe(
        switchMap((payload) => {
          const requestId = ++this.updateProfileRequestId;
          this.startMutation('profile');

          return this.http
            .put<UpdateLoggedUserResponse>(this.updateProfileUrl, payload, {
              headers: this.authHeaders(),
            })
            .pipe(
              catchError((err: unknown) => {
                if (requestId === this.updateProfileRequestId) {
                  this.applyError(err, 'Failed to update profile');
                }
                return of(null);
              }),
              finalize(() => this.finishMutation(requestId, this.updateProfileRequestId)),
            );
        }),
      )
      .subscribe((response) => {
        if (!response) {
          return;
        }
        const nextUser = response.user ?? response.data;
        if (nextUser) {
          this._user.set(nextUser);
        } else {
          const current = this._user();
          if (current) {
            this.getMe(current._id);
          }
        }
        this._message.set(response.message ?? 'Profile updated successfully');
      });
  }

  private bindChangePassword(): void {
    this.changePasswordRequest$
      .pipe(
        switchMap((payload) => {
          const requestId = ++this.changePasswordRequestId;
          this.startMutation('password');

          return this.http
            .put<UpdateLoggedUserPasswordResponse>(this.changePasswordUrl, payload, {
              headers: this.authHeaders(),
            })
            .pipe(
              catchError((err: unknown) => {
                if (requestId === this.changePasswordRequestId) {
                  this.applyError(err, 'Failed to update password');
                }
                return of(null);
              }),
              finalize(() => this.finishMutation(requestId, this.changePasswordRequestId)),
            );
        }),
      )
      .subscribe((response) => {
        if (!response) {
          return;
        }
        if (response.token) {
          this.authService.applyToken(response.token);
        }
        this._message.set(response.message ?? 'Password updated successfully');
      });
  }

  private bindAddAddress(): void {
    this.addAddressRequest$
      .pipe(
        switchMap((payload) => {
          const requestId = ++this.addAddressRequestId;
          this.startMutation('address');

          return this.http
            .post<AddressMutationResponse>(
              this.addressesUrl,
              {
                name: payload.name,
                alias: payload.name,
                details: payload.details,
                phone: payload.phone,
                city: payload.city,
              },
              { headers: this.authHeaders() },
            )
            .pipe(
              catchError((err: unknown) => {
                if (requestId === this.addAddressRequestId) {
                  this.applyError(err, 'Failed to save address');
                }
                return of(null);
              }),
              finalize(() => this.finishMutation(requestId, this.addAddressRequestId)),
            );
        }),
      )
      .subscribe((response) => {
        if (!response) {
          return;
        }
        this._addresses.set(response.data ?? []);
        this._message.set(response.message ?? 'Address saved successfully');
      });
  }

  private bindUpdateAddress(): void {
    this.updateAddressRequest$
      .pipe(
        switchMap(({ id, payload }) => {
          const requestId = ++this.updateAddressRequestId;
          this.startMutation('address');

          return this.http
            .put<AddressMutationResponse>(
              `${environment.apiUrl}${API_ENDPOINTS.users.addressById(id)}`,
              {
                name: payload.name,
                alias: payload.name,
                details: payload.details,
                phone: payload.phone,
                city: payload.city,
              },
              { headers: this.authHeaders() },
            )
            .pipe(
              catchError((err: unknown) => {
                if (requestId === this.updateAddressRequestId) {
                  this.applyError(err, 'Failed to update address');
                }
                return of(null);
              }),
              finalize(() => this.finishMutation(requestId, this.updateAddressRequestId)),
            );
        }),
      )
      .subscribe((response) => {
        if (!response) {
          return;
        }
        if (Array.isArray(response.data)) {
          this._addresses.set(response.data);
        } else {
          this.getAddresses();
        }
        this._message.set(response.message ?? 'Address updated successfully');
      });
  }

  private bindRemoveAddress(): void {
    this.removeAddressRequest$
      .pipe(
        switchMap((id) => {
          const requestId = ++this.removeAddressRequestId;
          this.startMutation('address');

          return this.http
            .delete<AddressMutationResponse>(
              `${environment.apiUrl}${API_ENDPOINTS.users.removeAddress(id)}`,
              { headers: this.authHeaders() },
            )
            .pipe(
              catchError((err: unknown) => {
                if (requestId === this.removeAddressRequestId) {
                  this.applyError(err, 'Failed to remove address');
                }
                return of(null);
              }),
              finalize(() => this.finishMutation(requestId, this.removeAddressRequestId)),
            );
        }),
      )
      .subscribe((response) => {
        if (!response) {
          return;
        }
        this._addresses.set(response.data ?? []);
        this._message.set(response.message ?? 'Address removed successfully');
      });
  }

  private startMutation(pending: 'profile' | 'password' | 'address'): void {
    this._loading.set(true);
    this._error.set(null);
    this._errorField.set(null);
    this._message.set(null);
    this._profilePending.set(pending);
    this._statusScope.set(pending);
  }

  private finishMutation(requestId: number, currentId: number): void {
    if (requestId === currentId) {
      this._loading.set(false);
      this._profilePending.set(null);
    }
  }

  private authHeaders(): HttpHeaders {
    return new HttpHeaders({ token: this.authService.token() ?? '' });
  }

  private applyError(err: unknown, fallback: string): void {
    const parsed = this.parseApiError(err, fallback);
    this._error.set(parsed.message);
    this._errorField.set(parsed.field);
  }

  private parseApiError(
    err: unknown,
    fallback: string,
  ): { message: string; field: string | null } {
    if (!(err instanceof HttpErrorResponse)) {
      return { message: fallback, field: null };
    }

    const body = err.error as
      | {
          message?: string;
          errors?: { msg?: string; param?: string } | Array<{ msg?: string; param?: string }>;
        }
      | string
      | null;

    if (typeof body === 'string' && body.trim()) {
      return { message: body, field: null };
    }

    if (body && typeof body === 'object') {
      const detail = Array.isArray(body.errors) ? body.errors[0] : body.errors;
      const fieldMsg = detail?.msg?.trim();
      const field = detail?.param?.trim() || null;
      const topMsg = body.message?.trim();

      if (fieldMsg) {
        return { message: fieldMsg, field };
      }

      if (topMsg && topMsg.toLowerCase() !== 'fail') {
        return { message: topMsg, field };
      }

      return { message: fallback, field };
    }

    return { message: err.message || fallback, field: null };
  }

  private deleteCookie(name: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax; Secure`;
  }
}
