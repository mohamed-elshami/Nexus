# Nexus

## Introduction

**Nexus** is an e-commerce storefront built with Angular. Shoppers can browse the catalog, search and filter products, view product details and reviews, save products to a wishlist, manage a shopping cart, and place orders with cash on delivery or card payment through Stripe.

The application uses server-side rendering and prerendering, so pages are delivered as HTML with their titles, descriptions, canonical links, and structured data. Product, category, brand, cart, wishlist, order, and account data come from the [Route Misr e-commerce API](https://ecommerce.routemisr.com).

The interface is in English and adapts to desktop, tablet, and mobile screens.

## Live website

[https://commerce-nexus.vercel.app/](https://commerce-nexus.vercel.app/)

Source code: [https://github.com/mohamed-elshami/Nexus](https://github.com/mohamed-elshami/Nexus)

## Features

- Home page with featured products, categories, brands, and deals
- Product catalog with search, category, brand, price, and rating filters, sorting, pagination, and grid or list view
- Product details with an image gallery, zoom, quantity selection, related products, and customer reviews
- Review submission for signed-in users
- Categories, subcategories, and brands
- Wishlist for saved products
- Shopping cart with quantity updates and coupon codes
- Checkout with saved delivery addresses, cash on delivery, and Stripe card payment
- Order confirmation and order history
- Registration, sign in, and password reset with a one-time code
- Profile details, password change, and delivery address management
- Sign-in protection for the cart, checkout, order confirmation, profile, orders, and wishlist
- Help center, terms of service, and a not-found page
- SEO metadata: page titles, descriptions, canonical links, Open Graph and Twitter cards, share images, and JSON-LD structured data
- `robots.txt` and a sitemap that includes the public pages and the products from the API
- HTTP 404 responses for unknown URLs and missing products

## Tech stack

| Area | Technology |
|---|---|
| Framework | Angular 22, standalone components |
| Language | TypeScript |
| Rendering | Angular SSR with prerendering, served by Express 5 |
| State and async data | Angular signals and RxJS |
| Forms | Angular reactive forms |
| Styling | Tailwind CSS 4 |
| HTTP | Angular `HttpClient` |
| Data source | Route Misr e-commerce API at `https://ecommerce.routemisr.com` |
| Unit tests | Vitest |
| Hosting | Vercel |

## Getting started

### Requirements

- Node.js `^22.22.3`, `^24.15.0`, or `>=26.0.0`, as required by Angular 22
- npm, matching the `npm@11.17.0` package manager declared in `package.json`

### Install

```bash
npm install
```

### Run the development server

```bash
npm start
```

Open `http://localhost:4200/`.

### Build for production

```bash
npm run build
```

The build writes the browser files to `dist/nexus/browser` and the server to `dist/nexus/server`.

### Run the production server

```bash
npm run serve:ssr:nexus
```

The server listens on port 4000 by default. Set the `PORT` environment variable to use another port.

Production rendering accepts requests for hosts listed in `allowedHosts` in `angular.json`. Additional hosts can be supplied with the `NG_ALLOWED_HOSTS` environment variable, separated by commas.

### Run unit tests

```bash
npm test
```

## Routes

| Path | Page | Access |
|---|---|---|
| `/` | Home | Public |
| `/products` | Product catalog | Public |
| `/products/:id` | Product details | Public |
| `/categories` | Categories | Public |
| `/brands` | Brands | Public |
| `/help` | Help center | Public |
| `/terms` | Terms of service | Public |
| `/login` | Sign in | Public |
| `/register` | Create an account | Public |
| `/forgot-password` | Reset password | Public |
| `/cart` | Shopping cart | Signed in |
| `/checkout` | Checkout | Signed in |
| `/checkout/success` | Order confirmation | Signed in |
| `/wishlist` | Wishlist | Signed in |
| `/orders` | Order history | Signed in |
| `/profile` | Profile and addresses | Signed in |
| `/allorders` | Redirects to `/checkout/success` | |
| `/address` | Redirects to `/profile` | |
| `/addresses` | Redirects to `/profile#addresses` | |
| Any other path | Not-found page, HTTP 404 | Public |

`/robots.txt` and `/sitemap.xml` are served by the Express server.

## Project structure

```text
nexus/
├── public/                     Static files: favicon, logo, and share image
├── src/
│   ├── index.html
│   ├── main.ts                 Browser entry
│   ├── main.server.ts          Server entry
│   ├── server.ts               Express server, robots.txt, sitemap, and HTML metadata
│   ├── styles.css
│   ├── environments/           API base URL for development and production
│   └── app/
│       ├── core/               API endpoints, auth token interceptor, and page metadata
│       ├── features/           Feature pages, components, services, and models
│       ├── layouts/            Website layout and authentication layout
│       ├── shared/             Header, footer, breadcrumbs, pagination, and shared UI
│       ├── app.routes.ts       Application routes and page metadata
│       ├── app.routes.server.ts
│       ├── app.config.ts
│       └── app.config.server.ts
├── angular.json
├── package.json
├── README.md
└── ARCHITECTURE.md
```

The design of the application is described in [ARCHITECTURE.md](ARCHITECTURE.md).

## API

The frontend calls the Route Misr API at `https://ecommerce.routemisr.com`. Endpoint paths are defined in `src/app/core/constants/api-endpoints.ts`.

Signed-in requests send the session token in the `token` header. The token is stored in a cookie named `token` with `path=/`, `SameSite=Lax`, and `Secure`.

## Author

**Mohamed Samir Elshami**

- Portfolio: [https://mohamed-elshami-dev.vercel.app/](https://mohamed-elshami-dev.vercel.app/)
- LinkedIn: [https://www.linkedin.com/in/mohamed-samir-dev](https://www.linkedin.com/in/mohamed-samir-dev)
