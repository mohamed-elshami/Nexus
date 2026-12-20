import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { CartService } from '../../../cart/services/cart.service';
import { GridProductCard } from '../../../products/components/grid-product-card/grid-product-card';
import { Product } from '../../../products/models/product.model';
import { WishlistService } from '../../services/wishlist.service';

@Component({
  selector: 'app-wishlist',
  imports: [Breadcrumbs, RouterLink, GridProductCard],
  templateUrl: './wishlist.html',
})
export class Wishlist implements OnInit {
  private readonly wishlistService = inject(WishlistService);
  private readonly cartService = inject(CartService);

  readonly products = this.wishlistService.products;
  readonly count = this.wishlistService.count;
  readonly loading = this.wishlistService.loading;
  readonly error = this.wishlistService.error;
  readonly message = this.wishlistService.message;
  readonly isEmpty = this.wishlistService.isEmpty;
  readonly cartMutating = this.cartService.mutating;
  readonly skeletons = [1, 2, 3, 4];

  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Wishlist', path: '/wishlist' },
  ];

  ngOnInit(): void {
    this.wishlistService.getWishlist();
  }

  addToCart(product: Product): void {
    this.cartService.addToCart(product._id || product.id);
  }

  remove(product: Product): void {
    this.wishlistService.remove(product._id || product.id);
  }

  dismissStatus(): void {
    this.wishlistService.clearStatus();
  }
}
