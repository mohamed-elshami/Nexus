import { RenderMode, ServerRoute } from '@angular/ssr';

const prerenderedPaths = [
  '',
  'categories',
  'brands',
  'products',
  'cart',
  'checkout',
  'checkout/success',
  'profile',
  'orders',
  'wishlist',
  'help',
  'terms',
  'login',
  'register',
  'forgot-password',
];

export const serverRoutes: ServerRoute[] = [
  {
    path: 'products/:id',
    renderMode: RenderMode.Server,
  },
  ...prerenderedPaths.map(
    (path): ServerRoute => ({
      path,
      renderMode: RenderMode.Prerender,
    }),
  ),
  // Redirects need to run on the server so they keep their redirect status.
  ...['allorders', 'address', 'addresses'].map(
    (path): ServerRoute => ({
      path,
      renderMode: RenderMode.Server,
    }),
  ),
  {
    path: '**',
    renderMode: RenderMode.Server,
    status: 404,
  },
];
