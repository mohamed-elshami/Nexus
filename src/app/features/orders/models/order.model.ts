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
  id?: string;
  title?: string;
  imageCover?: string;
}

export interface OrderItem {
  _id?: string;
  count: number;
  price: number;
  product: OrderProductRef | string;
}

export interface OrderUserRef {
  _id?: string;
  name?: string;
  email?: string;
  phone?: string;
}

export interface OrderData {
  _id: string;
  id?: string;
  user?: string | OrderUserRef;
  cartItems?: OrderItem[];
  shippingAddress?: ShippingAddress;
  taxPrice?: number;
  shippingPrice?: number;
  totalOrderPrice?: number;
  paymentMethodType?: 'cash' | 'card';
  isPaid?: boolean;
  isDelivered?: boolean;
  paidAt?: string;
  deliveredAt?: string;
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
