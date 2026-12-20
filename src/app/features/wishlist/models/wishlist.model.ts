import { Product } from '../../products/models/product.model';

export interface WishlistResponse {
  status: string;
  count?: number;
  message?: string;
  data: Product[];
}

/** Add and remove responses return the saved product ids. */
export interface WishlistMutationResponse {
  status: string;
  message?: string;
  data: string[];
}
