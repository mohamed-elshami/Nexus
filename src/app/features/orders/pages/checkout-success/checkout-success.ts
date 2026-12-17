import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { CartService } from '../../../cart/services/cart.service';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-checkout-success',
  imports: [Breadcrumbs, RouterLink, DecimalPipe],
  templateUrl: './checkout-success.html',
})
export class CheckoutSuccess implements OnInit {
  private readonly orderService = inject(OrderService);
  private readonly cartService = inject(CartService);

  readonly lastOrder = this.orderService.lastOrder;
  readonly message = this.orderService.message;

  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Order Confirmed', path: '/checkout/success' },
  ];

  ngOnInit(): void {
    // Stripe returns here via /allorders → cart is cleared on the server.
    this.cartService.getCart();
  }
}
