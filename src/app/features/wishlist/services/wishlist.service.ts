import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, catchError, concatMap, finalize, map, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { API_ENDPOINTS } from '../../../core/constants/api-endpoints';
import { AuthService } from '../../auth/services/auth.service';
import { Product } from '../../products/models/product.model';
import { WishlistMutationResponse, WishlistResponse } from '../models/wishlist.model';

@Injectable({
  providedIn: 'root',
})
export class WishlistService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  private readonly wishlistUrl = `${environment.apiUrl}${API_ENDPOINTS.wishlist.root}`;

  private readonly _products = signal<Product[]>([]);
  private readonly _ids = signal<ReadonlySet<string>>(new Set());
  private readonly _loading = signal(false);
  private readonly _mutating = signal(false);
  private readonly _pendingProductId = signal<string | null>(null);
  private readonly _error = signal<string | null>(null);
  private readonly _message = signal<string | null>(null);
  private readonly _loaded = signal(false);

  readonly products = this._products.asReadonly();
  readonly ids = this._ids.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly mutating = this._mutating.asReadonly();
  readonly pendingProductId = this._pendingProductId.asReadonly();
  readonly error = this._error.asReadonly();
  readonly message = this._message.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  readonly count = computed(() => this._ids().size);
  readonly isEmpty = computed(() => this._products().length === 0);

  private readonly getRequest$ = new Subject<void>();
  private readonly mutationRequest$ = new Subject<{
    productId: string;
    action: 'toggle' | 'remove';
  }>();

  private getRequestId = 0;
  private mutationRequestId = 0;
  private pendingMutations = 0;

  constructor() {
    this.bindGet();
    this.bindMutations();

    this.authService.sessionUserId.subscribe((id) => {
      if (!id) {
        this.getRequestId++;
        this.mutationRequestId++;
        this.reset();
        return;
      }
      this.getWishlist();
    });

    if (this.authService.isAuthenticated()) {
      this.getWishlist();
    }
  }

  getWishlist(): void {
    if (!this.authService.token()) {
      this.reset();
      return;
    }
    this.getRequest$.next();
  }

  isInWishlist(productId: string): boolean {
    return this._ids().has(productId);
  }

  toggle(productId: string): void {
    if (!productId) {
      return;
    }
    if (!this.authService.isAuthenticated()) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }
    this.mutationRequest$.next({ productId, action: 'toggle' });
  }

  remove(productId: string): void {
    if (!productId || !this.authService.isAuthenticated()) {
      return;
    }
    this.mutationRequest$.next({ productId, action: 'remove' });
  }

  clearStatus(): void {
    this._error.set(null);
    this._message.set(null);
  }

  private bindGet(): void {
    this.getRequest$
      .pipe(
        switchMap(() => {
          const requestId = ++this.getRequestId;
          this._loading.set(true);
          this._error.set(null);

          return this.http
            .get<WishlistResponse>(this.wishlistUrl, { headers: this.authHeaders() })
            .pipe(
              map((response) => ({ response, requestId })),
              catchError((err: unknown) => {
                if (requestId === this.getRequestId) {
                  this._error.set(this.readError(err, 'Failed to load wishlist'));
                }
                return of({ response: null, requestId });
              }),
              finalize(() => {
                if (requestId === this.getRequestId) {
                  this._loading.set(false);
                }
              }),
            );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.getRequestId || !result.response) {
          return;
        }
        this.applyProducts(result.response.data ?? []);
        this._loaded.set(true);
      });
  }

  private bindMutations(): void {
    this.mutationRequest$
      .pipe(
        concatMap(({ productId, action }) => {
          const remove = action === 'remove' || this.isInWishlist(productId);
          const requestId = this.mutationRequestId;
          this.pendingMutations++;
          this._mutating.set(true);
          this._pendingProductId.set(productId);
          this._error.set(null);
          this._message.set(null);

          const request = remove
            ? this.http.delete<WishlistMutationResponse>(
                `${environment.apiUrl}${API_ENDPOINTS.wishlist.item(productId)}`,
                { headers: this.authHeaders() },
              )
            : this.http.post<WishlistMutationResponse>(
                this.wishlistUrl,
                { productId },
                { headers: this.authHeaders() },
              );

          return request.pipe(
            map((response) => ({ response, requestId, productId, remove, failed: false })),
            catchError((err: unknown) => {
              if (requestId === this.mutationRequestId) {
                this._error.set(
                  this.readError(
                    err,
                    remove ? 'Failed to remove from wishlist' : 'Failed to add to wishlist',
                  ),
                );
              }
              return of({ response: null, requestId, productId, remove, failed: true });
            }),
            finalize(() => {
              this.pendingMutations = Math.max(0, this.pendingMutations - 1);
              if (this.pendingMutations === 0) {
                this._mutating.set(false);
                this._pendingProductId.set(null);
              }
            }),
          );
        }),
      )
      .subscribe((result) => {
        if (result.requestId !== this.mutationRequestId || result.failed || !result.response) {
          return;
        }

        const ids = (result.response.data ?? []).filter((id) => typeof id === 'string');
        this._ids.set(new Set(ids));
        // Drop any wishlist read that started before this change.
        this.getRequestId++;

        if (result.remove) {
          this._products.update((products) =>
            products.filter((product) => ids.includes(this.productId(product))),
          );
        }
        if (!result.remove || this._products().length !== ids.length) {
          // POST returns ids only, so reload the populated products.
          this.getWishlist();
        } else {
          this._loading.set(false);
        }

        this._message.set(result.remove ? 'Removed from wishlist' : 'Added to wishlist');
      });
  }

  private applyProducts(products: Product[]): void {
    this._products.set(products);
    this._ids.set(new Set(products.map((product) => this.productId(product)).filter(Boolean)));
  }

  private productId(product: Product): string {
    return product._id || product.id || '';
  }

  private reset(): void {
    this._products.set([]);
    this._ids.set(new Set());
    this._loaded.set(false);
    this._loading.set(false);
    this._mutating.set(false);
    this._pendingProductId.set(null);
    this._error.set(null);
    this._message.set(null);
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
