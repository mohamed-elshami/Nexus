export const API_ENDPOINTS = {
  auth: {
    signup: '/api/v1/auth/signup',
    signin: '/api/v1/auth/signin',
    forgotPassword: '/api/v1/auth/forgotPasswords',
    verifyResetCode: '/api/v1/auth/verifyResetCode',
    resetPassword: '/api/v1/auth/resetPassword',
    verifyToken: '/api/v1/auth/verifyToken',
  },
  products: {
    list: '/api/v1/products',
    byId: (id: string) => `/api/v1/products/${id}`,
  },
  categories: {
    list: '/api/v1/categories',
    byId: (id: string) => `/api/v1/categories/${id}`,
  },
  subcategories: {
    list: '/api/v1/subcategories',
    byId: (id: string) => `/api/v1/subcategories/${id}`,
    byCategory: (categoryId: string) => `/api/v1/categories/${categoryId}/subcategories`,
  },
  users: {
    changePassword: '/api/v1/users/changeMyPassword',
    me: (id: string) => `/api/v1/users/${id}`,
    updateMyProfile: '/api/v1/users/updateMe',
    addresses: '/api/v1/addresses',
    addressById: (id: string) => `/api/v1/addresses/${id}`,
    removeAddress: (id: string) => `/api/v1/addresses/${id}`,
  },
  brands: {
    list: '/api/v1/brands',
    byId: (id: string) => `/api/v1/brands/${id}`,
  },
  reviews: {
    list: '/api/v1/reviews',
    byId: (id: string) => `/api/v1/reviews/${id}`,
    byProduct: (productId: string) => `/api/v1/products/${productId}/reviews`,
  },
  cart: {
    root: '/api/v2/cart',
    item: (productId: string) => `/api/v2/cart/${productId}`,
    applyCoupon: '/api/v2/cart/applyCoupon',
  },
  wishlist: {
    root: '/api/v1/wishlist',
    item: (productId: string) => `/api/v1/wishlist/${productId}`,
  },
  orders: {
    cash: (cartId: string) => `/api/v2/orders/${cartId}`,
    checkoutSession: (cartId: string) => `/api/v1/orders/checkout-session/${cartId}`,
    byUser: (userId: string) => `/api/v1/orders/user/${userId}`,
  },
};
