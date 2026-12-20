import { DecimalPipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { API_ENDPOINTS } from '../../../../core/constants/api-endpoints';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { Product, Products } from '../../../products/models/product.model';
import { CartItem } from '../../models/cart.model';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-cart',
  imports: [Breadcrumbs, RouterLink, DecimalPipe, FormsModule],
  templateUrl: './cart.html',
})
export class Cart implements OnInit {
  private readonly cartService = inject(CartService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly items = this.cartService.items;
  readonly numOfCartItems = this.cartService.numOfCartItems;
  readonly totalCartPrice = this.cartService.totalCartPrice;
  readonly isEmpty = this.cartService.isEmpty;
  readonly loading = this.cartService.loading;
  readonly mutating = this.cartService.mutating;
  readonly pendingProductId = this.cartService.pendingProductId;
  readonly error = this.cartService.error;
  readonly message = this.cartService.message;

  readonly recommendations = signal<Product[]>([]);
  readonly recommendationsLoading = signal(false);
  readonly couponCode = signal('');

  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Shopping Bag', path: '/cart' },
  ];

  ngOnInit(): void {
    this.cartService.getCart();
    this.loadRecommendations();
  }

  productId(item: CartItem): string {
    return this.cartService.lineProductId(item);
  }

  lineTotal(item: CartItem): number {
    return item.price * item.count;
  }

  increase(item: CartItem): void {
    const id = this.productId(item);
    if (!id) {
      return;
    }
    this.cartService.updateCount(id, item.count + 1);
  }

  decrease(item: CartItem): void {
    const id = this.productId(item);
    if (!id) {
      return;
    }
    this.cartService.updateCount(id, item.count - 1);
  }

  remove(item: CartItem): void {
    const id = this.productId(item);
    if (!id) {
      return;
    }
    this.cartService.removeItem(id);
  }

  clearBag(): void {
    this.cartService.clearCart();
  }

  addRecommended(product: Product): void {
    this.cartService.addToCart(product._id);
  }

  dismissStatus(): void {
    this.cartService.clearStatus();
  }

  applyCoupon(): void {
    this.cartService.applyCoupon(this.couponCode());
  }

  goToCheckout(): void {
    void this.router.navigateByUrl('/checkout');
  }

  private loadRecommendations(): void {
    this.recommendationsLoading.set(true);
    this.http
      .get<Products>(`${environment.apiUrl}${API_ENDPOINTS.products.list}`, {
        params: new HttpParams().set('limit', '4').set('sort', '-sold'),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => of(null)),
        finalize(() => this.recommendationsLoading.set(false)),
      )
      .subscribe((response) => this.recommendations.set(response?.data ?? []));
  }
}
