import { Routes } from '@angular/router';
import { PageMetaData } from './core/seo/page-meta';
import { authGuard } from './features/auth/guards/auth.guard';
import { AuthLayout } from './layouts/auth-layout/auth-layout';
import { WebsiteLayout } from './layouts/website-layout/website-layout';

const authRobots = 'noindex,follow';

export const routes: Routes = [
  {
    path: '',
    component: WebsiteLayout,
    children: [
      {
        path: '',
        data: {
          pageMeta: {
            title: 'Next-Gen Shopping Experience',
            description:
              'Immerse yourself in precision-engineered electronics, flagship smartphones, and runway fashion. Unrivaled speed, certified genuine curation, delivered to your doorstep.',
          } satisfies PageMetaData,
        },
        loadComponent: () => import('./features/home/pages/home/home').then((m) => m.Home),
      },
      {
        path: 'categories',
        data: {
          pageMeta: {
            title: 'Explore All Categories & Departments',
            description:
              'Navigate through our collection of electronics, fashion, home living, and daily lifestyle essentials from official brand distributors.',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/categories/pages/categories/categories').then((m) => m.Categories),
      },
      {
        path: 'brands',
        data: {
          pageMeta: {
            title: 'Official Brand Stores & Flagship Partners',
            description:
              'Shop 100% genuine products directly from verified international and regional flagships with manufacturer warranty, sealed packaging, and direct doorstep support.',
          } satisfies PageMetaData,
        },
        loadComponent: () => import('./features/brands/pages/brands/brands').then((m) => m.Brands),
      },
      {
        path: 'products',
        data: {
          pageMeta: {
            title: 'Products',
            description:
              'Browse the Nexus catalog and narrow it by category, brand, price, and rating.',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/products/pages/products/products').then((m) => m.Products),
      },
      {
        path: 'products/:id',
        data: {
          pageMeta: {
            title: 'Product',
            description: 'View the price, photos, and reviews for this Nexus product.',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/products/pages/product-details/product-details').then(
            (m) => m.ProductDetails,
          ),
      },
      {
        path: 'cart',
        canActivate: [authGuard],
        data: {
          pageMeta: {
            title: 'Shopping Bag',
            description:
              'Review items in your Nexus cart, update quantities, and prepare for secure checkout.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () => import('./features/cart/pages/cart/cart').then((m) => m.Cart),
      },
      {
        path: 'checkout',
        canActivate: [authGuard],
        data: {
          pageMeta: {
            title: 'Secure Checkout',
            description:
              'Choose a delivery address and payment method to complete your Nexus order.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/orders/pages/checkout/checkout').then((m) => m.Checkout),
      },
      {
        path: 'checkout/success',
        canActivate: [authGuard],
        data: {
          pageMeta: {
            title: 'Order Confirmed',
            description: 'Your Nexus order was placed successfully.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/orders/pages/checkout-success/checkout-success').then(
            (m) => m.CheckoutSuccess,
          ),
      },
      // Route Misr Stripe success_url is `{origin}/allorders`
      {
        path: 'allorders',
        redirectTo: 'checkout/success',
        pathMatch: 'full',
      },
      {
        path: 'profile',
        canActivate: [authGuard],
        data: {
          pageMeta: {
            title: 'Profile & Addresses',
            description:
              'Update your Nexus profile details, change your password, and manage saved delivery addresses.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/user/pages/profile/profile').then((m) => m.Profile),
      },
      {
        path: 'address',
        redirectTo: 'profile',
        pathMatch: 'full',
      },
      {
        path: 'orders',
        canActivate: [authGuard],
        data: {
          pageMeta: {
            title: 'Order History',
            description: 'View and track your Nexus orders.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/orders/pages/orders/orders').then((m) => m.Orders),
      },
      {
        path: 'wishlist',
        canActivate: [authGuard],
        data: {
          pageMeta: {
            title: 'Wishlist',
            description: 'Products you saved for later on Nexus.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/wishlist/pages/wishlist/wishlist').then((m) => m.Wishlist),
      },
      {
        path: 'help',
        data: {
          pageMeta: {
            title: 'Help Center',
            description:
              'Find answers about Nexus orders, delivery, returns, payments, and your account.',
          } satisfies PageMetaData,
        },
        loadComponent: () => import('./features/info/pages/help/help').then((m) => m.Help),
      },
      {
        path: 'terms',
        data: {
          pageMeta: {
            title: 'Terms of Service',
            description: 'Read the terms for using the Nexus store.',
          } satisfies PageMetaData,
        },
        loadComponent: () => import('./features/info/pages/terms/terms').then((m) => m.Terms),
      },
      {
        path: 'addresses',
        redirectTo: '/profile#addresses',
      },
    ],
  },
  {
    path: '',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        data: {
          pageMeta: {
            title: 'Welcome back to Nexus',
            description:
              'Sign in to access your saved addresses, track live orders, and unlock member rewards.',
            robots: authRobots,
          } satisfies PageMetaData,
        },
        loadComponent: () => import('./features/auth/pages/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        data: {
          pageMeta: {
            title: 'Create your Nexus account',
            description:
              'Add your details to save addresses, track live orders, and unlock member rewards.',
            robots: authRobots,
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/auth/pages/register/register').then((m) => m.Register),
      },
      {
        path: 'forgot-password',
        data: {
          pageMeta: {
            title: 'Reset Your Password',
            description:
              'Verify your identity via the one-time passcode and establish a new password for your Nexus account.',
            robots: authRobots,
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/auth/pages/forgot-password/forgot-password').then(
            (m) => m.ForgotPassword,
          ),
      },
    ],
  },
  {
    path: '**',
    component: WebsiteLayout,
    children: [
      {
        path: '',
        data: {
          pageMeta: {
            title: 'Page Not Found',
            description: 'The page you requested could not be found on Nexus.',
            robots: 'noindex,follow',
          } satisfies PageMetaData,
        },
        loadComponent: () =>
          import('./features/info/pages/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
