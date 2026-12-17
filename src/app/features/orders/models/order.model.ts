export interface ShippingAddress {
  details: string;
  phone: string;
  city: string;
  /** Required by cash order (v2); optional for Stripe checkout-session. */
  postalCode?: string;
}

export interface CreateOrderPayload {
  shippingAddress: ShippingAddress;
}

export interface OrderProductRef {
  _id?: string;
  title?: string;
  imageCover?: string;
}

export interface OrderItem {
  count: number;
  price: number;
  product: OrderProductRef | string;
}

export interface OrderData {
  _id: string;
  id?: string;
  user?: string;
  cartItems?: OrderItem[];
  shippingAddress?: ShippingAddress;
  totalOrderPrice?: number;
  paymentMethodType?: 'cash' | 'card';
  isPaid?: boolean;
  isDelivered?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CashOrderResponse {
  status: string;
  message?: string;
  data: OrderData;
}

export interface CheckoutSessionResponse {
  status: string;
  message?: string;
  session: {
    url: string;
    id?: string;
  };
}
