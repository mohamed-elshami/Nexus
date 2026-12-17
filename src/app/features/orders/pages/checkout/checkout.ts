import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { CartService } from '../../../cart/services/cart.service';
import { Address, AddressPayload } from '../../../user/models/address.model';
import { UserService } from '../../../user/services/user.service';
import { ShippingAddress } from '../../models/order.model';
import { OrderService, PaymentMethod } from '../../services/order.service';

@Component({
  selector: 'app-checkout',
  imports: [Breadcrumbs, RouterLink, DecimalPipe, FormsModule],
  templateUrl: './checkout.html',
})
export class Checkout implements OnInit {
  private readonly cartService = inject(CartService);
  private readonly userService = inject(UserService);
  private readonly orderService = inject(OrderService);
  private readonly router = inject(Router);

  readonly items = this.cartService.items;
  readonly numOfCartItems = this.cartService.numOfCartItems;
  readonly totalCartPrice = this.cartService.totalCartPrice;
  readonly isEmpty = this.cartService.isEmpty;
  readonly cartLoading = this.cartService.loading;
  readonly cartMutating = this.cartService.mutating;
  readonly cartError = this.cartService.error;
  readonly cartMessage = this.cartService.message;

  readonly addresses = this.userService.addresses;
  readonly addressesLoading = this.userService.addressesLoading;
  readonly addressPending = this.userService.profilePending;
  readonly addressError = this.userService.error;
  readonly addressMessage = this.userService.message;
  readonly addressStatusScope = this.userService.statusScope;

  readonly orderLoading = this.orderService.loading;
  readonly orderError = this.orderService.error;

  readonly selectedAddressId = signal<string | null>(null);
  readonly paymentMethod = signal<PaymentMethod>('cash');
  readonly couponCode = signal('');
  readonly postalCode = signal('');
  readonly showAddressForm = signal(false);

  readonly newAddress = signal<AddressPayload>({
    name: '',
    details: '',
    phone: '',
    city: '',
  });

  readonly selectedAddress = computed(() => {
    const id = this.selectedAddressId();
    return this.addresses().find((address) => address._id === id) ?? null;
  });

  readonly canPlaceOrder = computed(() => {
    const hasAddress = Boolean(this.selectedAddress());
    const needsPostal = this.paymentMethod() === 'cash';
    const hasPostal = Boolean(this.postalCode().trim());
    return (
      hasAddress &&
      !this.isEmpty() &&
      !this.orderLoading() &&
      (!needsPostal || hasPostal)
    );
  });

  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Shopping Bag', path: '/cart' },
    { label: 'Secure Checkout', path: '/checkout' },
  ];

  constructor() {
    effect(() => {
      const list = this.addresses();
      if (!list.length) {
        this.selectedAddressId.set(null);
        return;
      }
      const current = this.selectedAddressId();
      if (!current || !list.some((address) => address._id === current)) {
        this.selectedAddressId.set(list[0]._id);
      }
    });
  }

  ngOnInit(): void {
    this.cartService.getCart();
    this.userService.getAddresses();
    this.orderService.clearStatus();
  }

  selectAddress(address: Address): void {
    this.selectedAddressId.set(address._id);
  }

  setPaymentMethod(method: PaymentMethod): void {
    this.paymentMethod.set(method);
  }

  toggleAddressForm(): void {
    this.showAddressForm.update((open) => !open);
  }

  updateNewAddress<K extends keyof AddressPayload>(key: K, value: AddressPayload[K]): void {
    this.newAddress.update((current) => ({ ...current, [key]: value }));
  }

  saveAddress(): void {
    const payload = this.newAddress();
    if (!payload.name.trim() || !payload.details.trim() || !payload.phone.trim() || !payload.city.trim()) {
      return;
    }
    this.userService.addAddress({
      name: payload.name.trim(),
      details: payload.details.trim(),
      phone: payload.phone.trim(),
      city: payload.city.trim(),
    });
    this.newAddress.set({ name: '', details: '', phone: '', city: '' });
    this.showAddressForm.set(false);
  }

  applyCoupon(): void {
    this.cartService.applyCoupon(this.couponCode());
  }

  placeOrder(): void {
    const address = this.selectedAddress();
    if (!address) {
      return;
    }
    const shipping: ShippingAddress = {
      details: address.details,
      phone: address.phone,
      city: address.city,
      postalCode: this.postalCode().trim() || undefined,
    };
    this.orderService.placeOrder(this.paymentMethod(), shipping);
  }

  dismissCartStatus(): void {
    this.cartService.clearStatus();
  }

  dismissOrderStatus(): void {
    this.orderService.clearStatus();
  }

  goToCart(): void {
    void this.router.navigateByUrl('/cart');
  }
}
