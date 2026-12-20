# Nexus Architecture

## Introduction

Nexus is an Angular 22 e-commerce storefront. It renders pages on the server, hydrates them in the browser, and loads catalog and account data from the Route Misr API at `https://ecommerce.routemisr.com`.

The live website is [https://commerce-nexus.vercel.app/](https://commerce-nexus.vercel.app/).

This document describes how the application is organized, how requests are rendered, and how authentication, data access, and SEO metadata work.

## Application layers

```text
Browser or crawler
        │
        ▼
Express server (src/server.ts)
  ├── /robots.txt and /sitemap.xml
  ├── static files from dist/nexus/browser
  └── Angular server-side rendering
        │
        ▼
Angular application (src/app)
  ├── layouts
  ├── feature pages and components
  ├── feature services
  ├── core: API endpoints, token interceptor, page metadata
  └── shared components
        │
        ▼
Route Misr API
```

The code is organized by responsibility:

| Folder | Responsibility |
|---|---|
| `src/app/core` | API endpoint paths, the HTTP interceptor that adds the auth token, and page metadata |
| `src/app/features` | Pages, components, services, and models for each feature |
| `src/app/layouts` | Page shells for the storefront and the authentication pages |
| `src/app/shared` | Components and directives used across features |
| `src/environments` | API base URL |
| `src/server.ts` | Express application that serves the rendered site |
| `public` | Favicon, logo, and social share image |

## Directory structure

```text
src/app/
├── core/
│   ├── constants/api-endpoints.ts
│   ├── interceptors/auth-token.interceptor.ts
│   └── seo/page-meta.ts
├── features/
│   ├── auth/
│   │   ├── guards/auth.guard.ts
│   │   ├── models/
│   │   ├── pages/login, register, forgot-password
│   │   └── services/auth.service.ts
│   ├── brands/
│   ├── cart/
│   ├── categories/
│   ├── home/
│   ├── info/
│   │   └── pages/help, terms, not-found
│   ├── orders/
│   │   └── pages/checkout, checkout-success, orders
│   ├── products/
│   │   ├── components/product cards, skeletons, filters
│   │   └── pages/products, product-details
│   ├── reviews/
│   ├── subcategories/
│   ├── user/
│   │   └── pages/profile
│   └── wishlist/
├── layouts/
│   ├── website-layout/
│   └── auth-layout/
├── shared/
│   ├── components/header, footer, breadcrumbs, pagination, route-loading
│   ├── directives/fade-in.ts
│   └── models/pagination.model.ts
├── app.routes.ts
├── app.routes.server.ts
├── app.config.ts
├── app.config.server.ts
└── app.ts
```

Feature folders group their pages, services, and models together. Components are standalone and load their feature pages lazily through `loadComponent` in `src/app/app.routes.ts`.

## Layouts

`WebsiteLayout` wraps the storefront pages and the not-found page. It renders the shared header, the routed page, and the footer.

`AuthLayout` wraps sign in, registration, and password reset.

The root component, `App`, renders the router outlet and the route loading indicator. It also starts `PageMeta`, which updates metadata when navigation finishes, and `UserService`.

## Routing

Routes are declared in `src/app/app.routes.ts`. Each page route includes `pageMeta` data with its title, description, and robots directive.

The cart, checkout, order confirmation, profile, orders, and wishlist routes use `authGuard`. In the browser, a visitor without a session is sent to `/login` with a `returnUrl` query parameter. During server rendering the guard allows the route, because the session cookie is read in the browser. Guests see only the Sign in action in the header.

Three legacy paths redirect:

- `/allorders` redirects to `/checkout/success`. The Stripe success URL returns to `/allorders`.
- `/address` redirects to `/profile`.
- `/addresses` redirects to `/profile#addresses`.

The `**` route renders the Nexus not-found page inside the website layout.

The router restores the scroll position on navigation and supports scrolling to fragment anchors.

## Server rendering

`src/app/app.routes.server.ts` chooses how each route is rendered.

| Route | Render mode |
|---|---|
| `/products/:id` | Rendered on the server for each request |
| Home, categories, brands, products, cart, checkout, order confirmation, profile, orders, wishlist, help, terms, login, register, forgot password | Prerendered during the build |
| `/allorders`, `/address`, `/addresses` | Rendered on the server so the redirect status is preserved |
| `**` | Rendered on the server with HTTP status 404 |

`src/server.ts` creates the Express application and passes page requests to `AngularNodeAppEngine`. It serves static files from the browser build before rendering pages.

`provideClientHydration()` in `src/app/app.config.ts` hydrates the server-rendered HTML in the browser.

Prerendered files contain the local address used while building. Before sending HTML, the server replaces the origin in `og:url`, the canonical link, local share image URLs, and structured data with the origin of the current request.

## Data access and state

Feature services call the API with Angular `HttpClient`. The API base URL is in `src/environments/environment.ts` and `src/environments/environment.production.ts`. Endpoint paths are collected in `src/app/core/constants/api-endpoints.ts`.

| Service | Data |
|---|---|
| `ProductService` | Product list, search, and product details |
| `CategoryService` | Categories |
| `SubcategoryService` | Subcategories |
| `BrandService` | Brands |
| `ReviewService` | Product reviews |
| `CartService` | Cart items, quantities, and coupons |
| `WishlistService` | Saved products |
| `OrderService` | Cash orders, Stripe checkout sessions, and order history |
| `UserService` | Profile and delivery addresses |
| `AuthService` | Registration, sign in, password reset, and session |

Services keep request state in private signals and expose it through readonly signals and computed values. Components read those signals in their templates. RxJS handles HTTP requests, cancellation of outdated requests with `switchMap`, and request identifiers that ignore responses from earlier requests.

The product list API returns at most 50 products per request. Product search loads the catalog pages and matches the keyword against the product title, brand, and category in the browser.

A product details request that receives HTTP 400 for an invalid id, or HTTP 404 for an id with no product, marks the product as not found. The page then shows the not-found page, uses the title `Page Not Found | Nexus` with `noindex,follow`, and sets the server response status to 404.

## Authentication and session

`AuthService` stores the session token in a cookie named `token`. The cookie uses `path=/`, `SameSite=Lax`, and `Secure`.

`authTokenInterceptor` adds the token to the `token` header on requests sent to the Route Misr API, unless the request already includes that header.

Password reset uses the API flow of requesting a reset code, verifying the code, and setting a new password.

## Checkout and orders

Checkout supports cash on delivery through `/api/v2/orders/:cartId` and card payment through a Stripe checkout session at `/api/v1/orders/checkout-session/:cartId`. The card checkout sends the application origin as the return URL. After a successful Stripe payment, the customer returns to `/allorders`, which redirects to `/checkout/success`.

Order history loads the signed-in user's orders from `/api/v1/orders/user/:userId`. The user id is read from the session token.

## SEO

`PageMeta` in `src/app/core/seo/page-meta.ts` sets:

- the document title, ending with `| Nexus`
- the meta description, limited to 160 characters
- the robots directive
- Open Graph title, description, type, URL, and image
- Twitter card, title, description, and image
- the canonical link
- JSON-LD structured data

The canonical link uses the origin and path. It keeps `?page=N` when the page number is greater than 1, and it leaves out search and filter parameters.

The home page includes `WebSite` and `Organization` structured data. Other indexable pages include `WebPage` data. Product pages include `Product` data with the price in EGP, availability, brand, and aggregate rating, together with `BreadcrumbList` data. Pages with `noindex` do not include structured data.

Pages without a product image use `/nexus-share.png`. Product pages use the product image. Twitter cards use `summary_large_image`.

Product descriptions that consist of specification labels are replaced in the metadata with a sentence that names the product, brand, category, and price.

The Express server provides:

- `/robots.txt`, which allows crawling and points to the sitemap
- `/sitemap.xml`, which lists `/`, `/products`, `/categories`, `/brands`, `/help`, `/terms`, and the products returned by the API

The product list used by the sitemap is cached for 10 minutes. If that list cannot be loaded, the sitemap still includes the public pages.

## Styling

Styles use Tailwind CSS 4 through `src/styles.css` and the PostCSS configuration in `.postcssrc.json`. Icons use Material Symbols. Shared visual elements include the header, footer, breadcrumbs, pagination, product cards, and loading skeletons.

## Build output

`npm run build` produces:

```text
dist/nexus/
├── browser/    Client files, static assets, and prerendered pages
└── server/     Server bundle, started with node dist/nexus/server/server.mjs
```

`npm run serve:ssr:nexus` starts that server. It listens on `PORT`, or on port 4000 when `PORT` is not set.
