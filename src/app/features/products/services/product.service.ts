import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import {
  Observable,
  Subject,
  catchError,
  expand,
  finalize,
  map,
  of,
  reduce,
  switchMap,
} from 'rxjs';
import { API_ENDPOINTS } from '../../../core/constants/api-endpoints';
import { environment } from '../../../../environments/environment';
import { PaginationMetadata } from '../../../shared/models/pagination.model';
import {
  Product,
  ProductQueryParams,
  ProductResponse,
  Products,
} from '../models/product.model';

const API_PAGE_LIMIT = 50;

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly productsBaseUrl = `${environment.apiUrl}${API_ENDPOINTS.products.list}`;
  private readonly productBaseUrl = (id: string) =>
    `${environment.apiUrl}${API_ENDPOINTS.products.byId(id)}`;

  private readonly _products = signal<Product[]>([]);
  private readonly _product = signal<Product | null>(null);
  private readonly _pagination = signal<PaginationMetadata | null>(null);
  private readonly _results = signal(0);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _notFound = signal(false);

  readonly products = this._products.asReadonly();
  readonly product = this._product.asReadonly();
  readonly pagination = this._pagination.asReadonly();
  readonly results = this._results.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly notFound = this._notFound.asReadonly();

  private readonly productsRequest$ = new Subject<ProductQueryParams | undefined>();
  private readonly productByIdRequest$ = new Subject<string>();
  private productsRequestId = 0;
  private productByIdRequestId = 0;

  constructor() {
    this.productsRequest$
      .pipe(
        switchMap((params) => {
          const requestId = ++this.productsRequestId;
          this._loading.set(true);
          this._error.set(null);

          const keyword = params?.keyword?.trim();
          const request$ = keyword
            ? this.searchProducts({ ...params, keyword })
            : this.http.get<Products>(this.productsBaseUrl, {
                params: this.buildParams(params),
              });

          return request$.pipe(
            map((response) => ({ response, requestId })),
            catchError((err) => {
              if (requestId === this.productsRequestId) {
                this._error.set(err?.message ?? 'Failed to load products');
                this._products.set([]);
                this._pagination.set(null);
                this._results.set(0);
              }
              return of({ response: null, requestId });
            }),
            finalize(() => {
              if (requestId === this.productsRequestId) {
                this._loading.set(false);
              }
            }),
          );
        }),
      )
      .subscribe(({ response, requestId }) => {
        if (!response || requestId !== this.productsRequestId) {
          return;
        }
        this._products.set(response.data);
        this._pagination.set(response.metadata);
        this._results.set(response.results);
      });

    this.productByIdRequest$
      .pipe(
        switchMap((id) => {
          const requestId = ++this.productByIdRequestId;
          this._loading.set(true);
          this._error.set(null);
          this._notFound.set(false);
          this._product.set(null);

          return this.http.get<ProductResponse>(this.productBaseUrl(id)).pipe(
            map((response) => ({ response, requestId })),
            catchError((err: unknown) => {
              if (requestId === this.productByIdRequestId) {
                const status = err instanceof HttpErrorResponse ? err.status : 0;
                // The API returns 400 for an invalid id and 404 for an id that has no product.
                this._notFound.set(status === 400 || status === 404);
                this._error.set(
                  err instanceof Error ? err.message : 'Failed to load product',
                );
                this._product.set(null);
              }
              return of(null);
            }),
            finalize(() => {
              if (requestId === this.productByIdRequestId) {
                this._loading.set(false);
              }
            }),
          );
        }),
      )
      .subscribe((result) => {
        if (!result || result.requestId !== this.productByIdRequestId) {
          return;
        }
        if (!result.response?.data) {
          this._notFound.set(true);
          this._product.set(null);
          return;
        }
        this._product.set(result.response.data);
      });
  }

  getProducts(params?: ProductQueryParams): void {
    this.productsRequest$.next(params);
  }

  getProductById(id: string): void {
    this.productByIdRequest$.next(id);
  }

  /**
   * The catalog API only matches an exact title, so a text search loads the
   * filtered catalog and matches title, brand, and category here.
   */
  private searchProducts(params: ProductQueryParams): Observable<Products> {
    const keyword = (params.keyword ?? '').trim().toLowerCase();
    const terms = keyword.split(/\s+/).filter(Boolean);
    const fetchPage = (page: number) =>
      this.http.get<Products>(this.productsBaseUrl, {
        params: this.buildParams({ ...params, page, limit: API_PAGE_LIMIT }),
      });

    return fetchPage(1).pipe(
      expand((response) => {
        const nextPage = response.metadata?.nextPage;
        return nextPage ? fetchPage(nextPage) : of();
      }),
      reduce((all, response) => all.concat(response.data ?? []), [] as Product[]),
      map((all) => {
        const matches = all.filter((product) => {
          const haystack = [
            product.title,
            product.brand?.name,
            product.category?.name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return terms.every((term) => haystack.includes(term));
        });

        const limit = params.limit ?? 12;
        const numberOfPages = Math.max(1, Math.ceil(matches.length / limit));
        const requested = params.page ?? 1;
        const currentPage = Math.min(Math.max(1, requested), numberOfPages);
        const start = (currentPage - 1) * limit;

        const metadata: PaginationMetadata = {
          currentPage,
          numberOfPages: matches.length ? numberOfPages : 0,
          limit,
        };
        if (currentPage < numberOfPages && matches.length) {
          metadata.nextPage = currentPage + 1;
        }
        if (currentPage > 1) {
          metadata.prevPage = currentPage - 1;
        }

        return {
          results: matches.length,
          metadata,
          data: matches.slice(start, start + limit),
        };
      }),
    );
  }

  private buildParams(params?: ProductQueryParams): HttpParams {
    let httpParams = new HttpParams();

    if (!params) {
      return httpParams;
    }

    if (params.page != null) {
      httpParams = httpParams.set('page', params.page);
    }

    if (params.limit != null) {
      httpParams = httpParams.set('limit', params.limit);
    }

    if (params.priceGte != null) {
      httpParams = httpParams.set('price[gte]', params.priceGte);
    }

    if (params.priceLte != null) {
      httpParams = httpParams.set('price[lte]', params.priceLte);
    }

    if (params.sort) {
      httpParams = httpParams.set('sort', params.sort);
    }

    params.brands?.forEach((brand) => {
      httpParams = httpParams.append('brand', brand);
    });

    params.categories?.forEach((category) => {
      httpParams = httpParams.append('category[in]', category);
    });

    if (params.subcategory) {
      httpParams = httpParams.set('subcategory', params.subcategory);
    }

    if (params.ratingsAverageGte != null) {
      httpParams = httpParams.set('ratingsAverage[gte]', params.ratingsAverageGte);
    }

    return httpParams;
  }
}
