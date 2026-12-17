import { Brand } from '../../brands/models/brand.model';
import { Category } from '../../categories/models/category.model';

export interface CartProductRef {
  _id: string;
  id?: string;
  title: string;
  imageCover: string;
  quantity?: number;
  price?: number;
  ratingsAverage?: number;
  brand?: Brand | null;
  category?: Category | null;
}

export interface CartItem {
  _id: string;
  count: number;
  price: number;
  product: CartProductRef;
}

/** Raw API line — product is populated on GET, often a bare id on POST/PUT. */
export interface CartItemRaw {
  _id: string;
  count: number;
  price: number;
  product: CartProductRef | string;
}

export interface CartData {
  _id: string;
  cartOwner: string;
  products: CartItem[];
  totalCartPrice: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartDataRaw {
  _id: string;
  cartOwner: string;
  products: CartItemRaw[];
  totalCartPrice: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CartResponse {
  status: string;
  message?: string;
  numOfCartItems: number;
  cartId?: string;
  data: CartDataRaw;
}

export interface AddToCartPayload {
  productId: string;
  count?: number;
}

export interface ApplyCouponPayload {
  couponName: string;
}
