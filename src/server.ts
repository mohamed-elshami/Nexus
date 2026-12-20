import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

function canonicalHref(req: express.Request, origin: string): string {
  const url = new URL(req.originalUrl, origin);
  const page = url.searchParams.get('page');
  const pageNumber = Number(page);
  const pageQuery =
    page && Number.isInteger(pageNumber) && pageNumber > 1 ? `?page=${pageNumber}` : '';
  return `${origin}${url.pathname}${pageQuery}`;
}

const app = express();
const angularApp = new AngularNodeAppEngine();

const API_URL = 'https://ecommerce.routemisr.com';
const SITEMAP_CACHE_MS = 10 * 60 * 1000;
const INDEXABLE_PATHS = ['/', '/products', '/categories', '/brands', '/help', '/terms'];
const configuredHosts = ['localhost', '127.0.0.1', '[::1]'];

interface SitemapProduct {
  id: string;
  updatedAt?: string;
}

let sitemapProducts: { expires: number; products: SitemapProduct[] } | null = null;

function requestOrigin(req: express.Request): string {
  return `${req.protocol}://${req.get('host')}`;
}

function isAllowedHost(req: express.Request): boolean {
  const fromEnv = (process.env['NG_ALLOWED_HOSTS'] ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  const allowed = [...configuredHosts, ...fromEnv];
  const hostname = req.hostname;
  return allowed.some(
    (host) =>
      host === '*' ||
      host === hostname ||
      (host.startsWith('*.') && hostname.endsWith(host.slice(1))),
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function loadSitemapProducts(): Promise<SitemapProduct[]> {
  if (sitemapProducts && sitemapProducts.expires > Date.now()) {
    return sitemapProducts.products;
  }

  const products: SitemapProduct[] = [];
  let page = 1;
  let nextPage: number | undefined = 1;

  while (nextPage) {
    const response = await fetch(`${API_URL}/api/v1/products?limit=50&page=${page}`);
    if (!response.ok) {
      throw new Error(`Product list request failed with status ${response.status}`);
    }
    const body = (await response.json()) as {
      data?: { _id?: string; id?: string; updatedAt?: string }[];
      metadata?: { nextPage?: number };
    };
    for (const product of body.data ?? []) {
      const id = product._id || product.id;
      if (id) {
        products.push({ id, updatedAt: product.updatedAt });
      }
    }
    const following = body.metadata?.nextPage;
    nextPage = following && following > page ? following : undefined;
    page = nextPage ?? page + 1;
  }

  sitemapProducts = { expires: Date.now() + SITEMAP_CACHE_MS, products };
  return products;
}

function sitemapEntry(location: string, lastModified?: string): string {
  const date = lastModified && !Number.isNaN(Date.parse(lastModified))
    ? `\n    <lastmod>${escapeXml(lastModified.slice(0, 10))}</lastmod>`
    : '';
  return `  <url>\n    <loc>${escapeXml(location)}</loc>${date}\n  </url>`;
}

app.get('/robots.txt', (req, res) => {
  if (!isAllowedHost(req)) {
    res.status(400).type('text/plain').send('Bad Request');
    return;
  }

  res
    .type('text/plain')
    .send(`User-agent: *\nAllow: /\n\nSitemap: ${requestOrigin(req)}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (req, res) => {
  if (!isAllowedHost(req)) {
    res.status(400).type('text/plain').send('Bad Request');
    return;
  }

  const origin = requestOrigin(req);
  const entries = INDEXABLE_PATHS.map((path) =>
    sitemapEntry(path === '/' ? `${origin}/` : `${origin}${path}`),
  );

  try {
    const products = await loadSitemapProducts();
    for (const product of products) {
      entries.push(
        sitemapEntry(`${origin}/products/${encodeURIComponent(product.id)}`, product.updatedAt),
      );
    }
  } catch (error) {
    console.error('Could not load products for the sitemap.', error);
  }

  res
    .type('application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`,
    );
});

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then(async (response) => {
      if (!response) {
        next();
        return;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/html')) {
        await writeResponseToNodeResponse(response, res);
        return;
      }

      // Prerendered pages record the temporary localhost address used during
      // the build. Replace that origin with the address of this request.
      const html = await response.text();
      const origin = `${req.protocol}://${req.get('host')}`;
      const updated = html
        .replace(
          /(<meta\s+property="og:url"\s+content=")https?:\/\/[^/"]+/g,
          `$1${origin}`,
        )
        .replace(
          /(<link\s+rel="canonical"\s+href=")[^"]*(")/g,
          (_match, prefix: string, suffix: string) => `${prefix}${canonicalHref(req, origin)}${suffix}`,
        )
        .replace(
          /(<(?:meta)\s+(?:property="og:image"|name="twitter:image")\s+content=")https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/g,
          `$1${origin}`,
        )
        .replace(
          /(<script[^>]*id="nexus-structured-data"[^>]*>)([\s\S]*?)(<\/script>)/g,
          (_match, prefix: string, json: string, suffix: string) =>
            `${prefix}${json.replace(/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/g, origin)}${suffix}`,
        );

      const headers = new Headers(response.headers);
      headers.delete('content-length');
      const rewritten = new Response(updated, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
      await writeResponseToNodeResponse(rewritten, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
