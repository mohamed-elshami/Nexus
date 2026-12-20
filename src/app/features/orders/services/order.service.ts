import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, catchError, finalize, map, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { API_ENDPOINTS } from '../../../core/constants/api-endpoints';
import { AuthService } from '../../auth/services/auth.service';
import { CartService } from '../../cart/services/cart.service';
import {
  CashOrderResponse,
  CheckoutSessionResponse,
  CreateOrderPayload,
  OrderData,
  ShippingAddress,
} from '../models/order.model';

export type PaymentMethod = 'cash' | 'card';

@Injectable({
  providedIn: 'root',
})
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _message = signal<string | null>(null);
  private readonly _lastOrder = signal<OrderData | null>(null);
  private readonly _orders = signal<OrderData[]>([]);
  private readonly _ordersLoading = signal(false);
  private readonly _ordersError = signal<string | null>(null);
  private readonly _ordersLoaded = signal(false);

  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly message = this._message.asReadonly();
  readonly lastOrder = this._lastOrder.asReadonly();
  readonly orders = this._orders.asReadonly();
  readonly ordersLoading = this._ordersLoading.asReadonly();
  readonly ordersError = this._ordersError.asReadonly();
  readonly ordersLoaded = this._ordersLoaded.asReadonly();

  private readonly cashRequest$ = new Subject<{ cartId: string; address: ShippingAddress }>();
  private readonly cardRequest$ = new Subject<{ cartId: string; address: ShippingAddress }>();
  private readonly ordersRequest$ = new Subject<string>();

  private cashRequestId = 0;
  private cardRequestId = 0;
  private ordersRequestId = 0;
  private currentUserId: string | null = null;

  constructor() {
    this.bindCashOrder();
    this.bindCardCheckout();
    this.bindUserOrders();

    this.authService.sessionUserId.subscribe((id) => {
      this.currentUserId = id;
      if (!id) {
        this.ordersRequestId++;
        this._orders.set([]);
        this._ordersLoaded.set(false);
        this._ordersLoading.set(false);
        this._ordersError.set(null);
      }
    });
  }

  /** Loads the signed-in user's orders from GET /api/v1/orders/user/{userId}. */
  getUserOrders(): void {
    if (!this.authService.token()) {
      this._orders.set([]);
      return;
    }

    const userId = this.currentUserId ?? this.userIdFromToken();
    if (!userId) {
      return;
    }
    this.ordersRequest$.next(userId);
  }

  placeOrder(method: PaymentMethod, address: ShippingAddress): void {
    const cartId = this.cartService.cartId();
    if (!cartId) {
      this._error.set('Your cart is empty or still loading. Try again in a moment.');
      return;
    }
    if (!this.authService.isAuthenticated()) {
      void this.router.navigateByUrl('/login');
      return;
    }

    if (method === 'cash') {
      this.cashRequest$.next({ cartId, address });
      return;
    }
    this.cardRequest$.next({ cartId, address });
  }

  clearStatus(): void {
    this.cashRequestId++;
    this.cardRequestId++;
    this._loading.set(false);
    this._error.set(null);
    this._message.set(null);
  }

  private bindCashOrder(): void {
    this.cashRequest$
      .pipe(
        switchMap(({ cartId, address }) => {
          const requestId = ++this.cashRequestId;
          this._loading.set(true);
          this._error.set(null);
          this._message.set(null);

          const postalCode = address.postalCode?.trim();
          if (!postalCode) {
            this._loading.set(false);
            this._error.set('Postal code is required for cash orders');
            return of({ response: null, requestId });
          }

          const payload: CreateOrderPayload = {
            shippingAddress: {
              details: address.details,
              phone: address.phone,
              city: address.city,
              postalCode,
            },
          };

          return this.http
            .post<CashOrderResponse>(
              `${environment.apiUrl}${API_ENDPOINTS.orders.cash(cartId)}`,
              payload,
              { headers: this.authHeaders() },
            )
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.cashRequestId) {
                  this._error.set(this.readError(err, 'Failed to place cash order'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.cashRequestId) {
                  this._loading.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.cashRequestId || !result.response) {
          return;
        }
        this._lastOrder.set(result.response.data ?? null);
        this._message.set(result.response.message ?? 'Order placed successfully');
        this.cartService.getCart();
        void this.router.navigateByUrl('/checkout/success');
      });
  }

  private bindCardCheckout(): void {
    this.cardRequest$
      .pipe(
        switchMap(({ cartId, address }) => {
          const requestId = ++this.cardRequestId;
          this._loading.set(true);
          this._error.set(null);
          this._message.set(null);

          // API expects ?url=<app origin> e.g. http://localhost:4200
          const returnUrl = isPlatformBrowser(this.platformId)
            ? window.location.origin
            : 'http://localhost:4200';

          const payload: CreateOrderPayload = {
            shippingAddress: {
              details: address.details,
              phone: address.phone,
              city: address.city,
            },
          };

          const sessionUrl = `${environment.apiUrl}${API_ENDPOINTS.orders.checkoutSession(cartId)}?url=${encodeURIComponent(returnUrl)}`;

          return this.http
            .post<CheckoutSessionResponse>(sessionUrl, payload, {
              headers: this.authHeaders(),
            })
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.cardRequestId) {
                  this._error.set(this.readError(err, 'Failed to start card checkout'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.cardRequestId) {
                  this._loading.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.cardRequestId || !result.response) {
          return;
        }

        const sessionUrl = result.response.session?.url;
        if (!sessionUrl || !isPlatformBrowser(this.platformId)) {
          this._error.set('Checkout session did not return a payment URL');
          return;
        }

        this._message.set(result.response.message ?? 'Redirecting to secure payment…');
        window.location.href = sessionUrl;
      });
  }

  private bindUserOrders(): void {
    this.ordersRequest$
      .pipe(
        switchMap((userId) => {
          const requestId = ++this.ordersRequestId;
          this._ordersLoading.set(true);
          this._ordersError.set(null);

          return this.http
            .get<OrderData[] | { data?: OrderData[] }>(
              `${environment.apiUrl}${API_ENDPOINTS.orders.byUser(userId)}`,
              { headers: this.authHeaders() },
            )
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.ordersRequestId) {
                  this._ordersError.set(this.readError(err, 'Failed to load orders'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.ordersRequestId) {
                  this._ordersLoading.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.ordersRequestId || !result.response) {
          return;
        }

        const list = Array.isArray(result.response)
          ? result.response
          : (result.response.data ?? []);
        const sorted = [...list].sort(
          (a, b) => Date.parse(b.createdAt ?? '') - Date.parse(a.createdAt ?? '') || 0,
        );
        this._orders.set(sorted);
        this._ordersLoaded.set(true);
      });
  }

  private userIdFromToken(): string | null {
    const token = this.authService.token();
    const payload = token?.split('.')[1];
    if (!payload || !isPlatformBrowser(this.platformId)) {
      return null;
    }
    try {
      const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = JSON.parse(atob(normalized)) as { id?: string };
      return decoded.id ?? null;
    } catch {
      return null;
    }
  }

  private authHeaders(): HttpHeaders {
    return new HttpHeaders({ token: this.authService.token() ?? '' });
  }

  private readError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { message?: string; errors?: { msg?: string } } | string | null;
      if (typeof body === 'string' && body.trim()) {
        return body;
      }
      if (body && typeof body === 'object') {
        return body.errors?.msg ?? body.message ?? fallback;
      }
      return err.message || fallback;
    }
    return fallback;
  }
}
