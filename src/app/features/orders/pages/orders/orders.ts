import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { OrderData, OrderItem } from '../../models/order.model';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-orders',
  imports: [Breadcrumbs, RouterLink, DatePipe, DecimalPipe],
  templateUrl: './orders.html',
})
export class Orders implements OnInit {
  private readonly orderService = inject(OrderService);

  readonly orders = this.orderService.orders;
  readonly loading = this.orderService.ordersLoading;
  readonly error = this.orderService.ordersError;
  readonly isEmpty = computed(() => this.orders().length === 0);
  readonly expandedId = signal<string | null>(null);
  readonly skeletons = [1, 2, 3];

  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Orders', path: '/orders' },
  ];

  ngOnInit(): void {
    this.orderService.getUserOrders();
  }

  retry(): void {
    this.orderService.getUserOrders();
  }

  toggleDetails(order: OrderData): void {
    this.expandedId.update((current) => (current === order._id ? null : order._id));
  }

  itemCount(order: OrderData): number {
    return (order.cartItems ?? []).reduce((sum, item) => sum + (item.count || 0), 0);
  }

  productId(item: OrderItem): string {
    if (typeof item.product === 'string') {
      return item.product;
    }
    return item.product?._id || item.product?.id || '';
  }

  productTitle(item: OrderItem): string {
    return typeof item.product === 'string' ? 'Product' : item.product?.title || 'Product';
  }

  productImage(item: OrderItem): string {
    return typeof item.product === 'string' ? '' : item.product?.imageCover || '';
  }

  paymentLabel(order: OrderData): string {
    return order.paymentMethodType === 'card' ? 'Card' : 'Cash on delivery';
  }
}
