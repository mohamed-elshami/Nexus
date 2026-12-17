import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, catchError, finalize, map, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { API_ENDPOINTS } from '../../../core/constants/api-endpoints';
import { AuthService } from '../../auth/services/auth.service';
import {
  CartData,
  CartItem,
  CartItemRaw,
  CartProductRef,
  CartResponse,
} from '../models/cart.model';

@Injectable({
  providedIn: 'root',
})
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  private readonly cartUrl = `${environment.apiUrl}${API_ENDPOINTS.cart.root}`;
  private readonly applyCouponUrl = `${environment.apiUrl}${API_ENDPOINTS.cart.applyCoupon}`;

  private readonly _cart = signal<CartData | null>(null);
  private readonly _numOfCartItems = signal(0);
  private readonly _cartId = signal<string | null>(null);
  private readonly _loading = signal(false);
  private readonly _mutating = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _message = signal<string | null>(null);
  private readonly _pendingProductId = signal<string | null>(null);

  readonly cart = this._cart.asReadonly();
  readonly numOfCartItems = this._numOfCartItems.asReadonly();
  readonly cartId = this._cartId.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly mutating = this._mutating.asReadonly();
  readonly error = this._error.asReadonly();
  readonly message = this._message.asReadonly();
  readonly pendingProductId = this._pendingProductId.asReadonly();

  readonly items = computed<CartItem[]>(() => this._cart()?.products ?? []);
  readonly totalCartPrice = computed(() => this._cart()?.totalCartPrice ?? 0);
  readonly isEmpty = computed(() => this.items().length === 0);

  private readonly getCartRequest$ = new Subject<void>();
  private readonly addRequest$ = new Subject<{ productId: string; count: number }>();
  private readonly updateRequest$ = new Subject<{ productId: string; count: number }>();
  private readonly removeRequest$ = new Subject<string>();
  private readonly clearRequest$ = new Subject<void>();
  private readonly applyCouponRequest$ = new Subject<string>();

  private getCartRequestId = 0;
  private addRequestId = 0;
  private updateRequestId = 0;
  private removeRequestId = 0;
  private clearRequestId = 0;
  private applyCouponRequestId = 0;

  constructor() {
    this.bindGetCart();
    this.bindAdd();
    this.bindUpdate();
    this.bindRemove();
    this.bindClear();
    this.bindApplyCoupon();

    this.authService.sessionUserId.subscribe((id) => {
      if (!id) {
        this.getCartRequestId++;
        this.resetCart();
        return;
      }
      this.getCart();
    });

    if (this.authService.isAuthenticated()) {
      this.getCart();
    }
  }

  getCart(): void {
    if (!this.authService.token()) {
      this.resetCart();
      return;
    }
    this.getCartRequest$.next();
  }

  /** Shared add-to-cart used from product cards, details, and home. */
  addToCart(productId: string, count = 1): void {
    if (!productId) {
      return;
    }
    if (!this.authService.isAuthenticated()) {
      void this.router.navigateByUrl('/login');
      return;
    }
    this.addRequest$.next({ productId, count: Math.max(1, count) });
  }

  updateCount(productId: string, count: number): void {
    if (!productId) {
      return;
    }
    if (count < 1) {
      this.removeItem(productId);
      return;
    }
    this.updateRequest$.next({ productId, count });
  }

  removeItem(productId: string): void {
    if (!productId) {
      return;
    }
    this.removeRequest$.next(productId);
  }

  clearCart(): void {
    this.clearRequest$.next();
  }

  applyCoupon(couponName: string): void {
    const name = couponName.trim();
    if (!name) {
      return;
    }
    this.applyCouponRequest$.next(name);
  }

  clearStatus(): void {
    this.addRequestId++;
    this.updateRequestId++;
    this.removeRequestId++;
    this.clearRequestId++;
    this.applyCouponRequestId++;
    this._mutating.set(false);
    this._pendingProductId.set(null);
    this._error.set(null);
    this._message.set(null);
  }

  private bindGetCart(): void {
    this.getCartRequest$
      .pipe(
        switchMap(() => {
          const requestId = ++this.getCartRequestId;
          this._loading.set(true);
          this._error.set(null);

          return this.http
            .get<CartResponse>(this.cartUrl, { headers: this.authHeaders() })
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.getCartRequestId) {
                  if (this.isEmptyCartError(err)) {
                    this.resetCart();
                  } else {
                    this._error.set(this.readError(err, 'Failed to load cart'));
                  }
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.getCartRequestId) {
                  this._loading.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.getCartRequestId || !result.response) {
          return;
        }
        this.applyCart(result.response);
      });
  }

  private bindAdd(): void {
    this.addRequest$
      .pipe(
        switchMap(({ productId, count }) => {
          const requestId = ++this.addRequestId;
          this._mutating.set(true);
          this._pendingProductId.set(productId);
          this._error.set(null);
          this._message.set(null);

          // 1) POST adds the product (API only accepts productId, always +1)
          // 2) If qty > 1, same PUT as updateCount sets the exact count
          return this.http
            .post<CartResponse>(this.cartUrl, { productId }, { headers: this.authHeaders() })
            .pipe(
              switchMap((response) => {
                if (count <= 1) {
                  return of({ response, requestId });
                }

                return this.http
                  .put<CartResponse>(
                    `${environment.apiUrl}${API_ENDPOINTS.cart.item(productId)}`,
                    { count },
                    { headers: this.authHeaders() },
                  )
                  .pipe(
                    map((updated) => ({ response: updated, requestId })),
                    catchError((err: unknown) => {
                      if (requestId === this.addRequestId) {
                        this.applyCart(response);
                        this.refreshCartIfUnpopulated(response);
                        this._error.set(
                          this.readError(err, 'Added to cart, but quantity update failed'),
                        );
                      }
                      return of({ response: null, requestId });
                    }),
                  );
              }),
              catchError((err: unknown) => {
                if (requestId === this.addRequestId) {
                  this._error.set(this.readError(err, 'Failed to add product to cart'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.addRequestId) {
                  this._mutating.set(false);
                  this._pendingProductId.set(null);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.addRequestId || !result.response) {
          return;
        }
        this.applyCart(result.response);
        this.refreshCartIfUnpopulated(result.response);
        this._message.set(result.response.message ?? 'Product added to cart');
      });
  }

  private bindUpdate(): void {
    this.updateRequest$
      .pipe(
        switchMap(({ productId, count }) => {
          const requestId = ++this.updateRequestId;
          this._mutating.set(true);
          this._pendingProductId.set(productId);
          this._error.set(null);

          return this.http
            .put<CartResponse>(
              `${environment.apiUrl}${API_ENDPOINTS.cart.item(productId)}`,
              { count },
              { headers: this.authHeaders() },
            )
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.updateRequestId) {
                  this._error.set(this.readError(err, 'Failed to update quantity'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.updateRequestId) {
                  this._mutating.set(false);
                  this._pendingProductId.set(null);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.updateRequestId || !result.response) {
          return;
        }
        this.applyCart(result.response);
      });
  }

  private bindRemove(): void {
    this.removeRequest$
      .pipe(
        switchMap((productId) => {
          const requestId = ++this.removeRequestId;
          this._mutating.set(true);
          this._pendingProductId.set(productId);
          this._error.set(null);

          return this.http
            .delete<CartResponse>(
              `${environment.apiUrl}${API_ENDPOINTS.cart.item(productId)}`,
              { headers: this.authHeaders() },
            )
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.removeRequestId) {
                  this._error.set(this.readError(err, 'Failed to remove item'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.removeRequestId) {
                  this._mutating.set(false);
                  this._pendingProductId.set(null);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.removeRequestId || !result.response) {
          return;
        }
        this.applyCart(result.response);
        this._message.set(result.response.message ?? 'Item removed from cart');
      });
  }

  private bindClear(): void {
    this.clearRequest$
      .pipe(
        switchMap(() => {
          const requestId = ++this.clearRequestId;
          this._mutating.set(true);
          this._error.set(null);

          return this.http
            .delete<{ message?: string }>(this.cartUrl, { headers: this.authHeaders() })
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.clearRequestId) {
                  this._error.set(this.readError(err, 'Failed to clear cart'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.clearRequestId) {
                  this._mutating.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.clearRequestId || !result.response) {
          return;
        }
        this.resetCart();
        this._message.set(result.response.message ?? 'Cart cleared');
      });
  }

  private bindApplyCoupon(): void {
    this.applyCouponRequest$
      .pipe(
        switchMap((couponName) => {
          const requestId = ++this.applyCouponRequestId;
          this._mutating.set(true);
          this._error.set(null);
          this._message.set(null);

          return this.http
            .put<CartResponse>(
              this.applyCouponUrl,
              { couponName },
              { headers: this.authHeaders() },
            )
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.applyCouponRequestId) {
                  this._error.set(this.readError(err, 'Failed to apply coupon'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.applyCouponRequestId) {
                  this._mutating.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.applyCouponRequestId || !result.response) {
          return;
        }
        this.applyCart(result.response);
        this.refreshCartIfUnpopulated(result.response);
        this._message.set(result.response.message ?? 'Coupon applied');
      });
  }

  private applyCart(response: CartResponse): void {
    const raw = response.data;
    if (!raw) {
      this.resetCart();
      return;
    }

    const products = (raw.products ?? []).map((item) => this.normalizeCartItem(item));
    this._cart.set({ ...raw, products });
    this._numOfCartItems.set(response.numOfCartItems ?? products.length);
    this._cartId.set(response.cartId ?? raw._id ?? null);
  }

  /** POST/PUT often return product as a bare id; GET returns the populated product. */
  private refreshCartIfUnpopulated(response: CartResponse): void {
    const products = response.data?.products ?? [];
    if (products.some((item) => typeof item.product === 'string')) {
      this.getCart();
    }
  }

  lineProductId(item: CartItem | CartItemRaw): string {
    if (typeof item.product === 'string') {
      return item.product;
    }
    return item.product?._id || item.product?.id || '';
  }

  private normalizeCartItem(item: CartItemRaw): CartItem {
    if (typeof item.product !== 'string') {
      return item as CartItem;
    }

    const stub: CartProductRef = {
      _id: item.product,
      title: 'Product',
      imageCover: '',
    };
    return { ...item, product: stub };
  }

  private resetCart(): void {
    this._cart.set(null);
    this._numOfCartItems.set(0);
    this._cartId.set(null);
  }

  private authHeaders(): HttpHeaders {
    return new HttpHeaders({ token: this.authService.token() ?? '' });
  }

  private isEmptyCartError(err: unknown): boolean {
    if (!(err instanceof HttpErrorResponse)) {
      return false;
    }
    return err.status === 404;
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
