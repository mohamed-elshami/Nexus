import { DOCUMENT, DatePipe, DecimalPipe, isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  PLATFORM_ID,
  RESPONSE_INIT,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { API_ENDPOINTS } from '../../../../core/constants/api-endpoints';
import { PageMeta } from '../../../../core/seo/page-meta';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { CartService } from '../../../cart/services/cart.service';
import { WishlistService } from '../../../wishlist/services/wishlist.service';
import { Product, Products } from '../../models/product.model';
import { ProductService } from '../../services/product.service';
import { AuthService } from '../../../auth/services/auth.service';
import { NotFound } from '../../../info/pages/not-found/not-found';
import { ReviewMutationResponse } from '../../../reviews/models/review.model';

@Component({
  selector: 'app-product-details',
  imports: [Breadcrumbs, RouterLink, DecimalPipe, DatePipe, NotFound],
  templateUrl: './product-details.html',
})
export class ProductDetails implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly cartService = inject(CartService);
  private readonly wishlistService = inject(WishlistService);
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pageMeta = inject(PageMeta);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly reviewSubmitting = signal(false);
  readonly reviewError = signal<string | null>(null);
  readonly reviewSuccess = signal<string | null>(null);

  readonly cartMutating = this.cartService.mutating;
  readonly cartPendingProductId = this.cartService.pendingProductId;
  readonly cartMessage = this.cartService.message;

  readonly product = this.productService.product;
  readonly loading = this.productService.loading;
  readonly error = this.productService.error;
  readonly notFound = this.productService.notFound;

  readonly id = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: '' },
  );

  readonly selectedImage = signal('');
  readonly zoomOpen = signal(false);
  readonly quantity = signal(1);
  readonly wishlistActive = computed(() => {
    const item = this.product();
    const productId = item?._id || item?.id || this.id();
    return productId ? this.wishlistService.ids().has(productId) : false;
  });
  readonly writeReviewOpen = signal(false);
  readonly cartAlertVisible = signal(false);
  readonly relatedProducts = signal<Product[]>([]);
  readonly draftRating = signal(4);
  readonly draftComment = signal('');

  readonly galleryImages = computed(() => {
    const item = this.product();
    if (!item) {
      return [] as string[];
    }
    return [...new Set([item.imageCover, ...(item.images ?? [])].filter(Boolean))];
  });

  readonly activeImage = computed(
    () => this.selectedImage() || this.galleryImages()[0] || '',
  );

  readonly activeImageIndex = computed(() => {
    const images = this.galleryImages();
    const active = this.activeImage();
    const index = images.indexOf(active);
    return index >= 0 ? index : 0;
  });

  readonly breadcrumbItems = computed<BreadcrumbItem[]>(() => {
    const item = this.product();
    const crumbs: BreadcrumbItem[] = [
      { label: 'Home', path: '/' },
      { label: 'Products', path: '/products' },
    ];

    if (item?.category?.name) {
      crumbs.push({ label: item.category.name, path: '/products' });
    }
    if (item?.brand?.name) {
      crumbs.push({ label: item.brand.name });
    }
    if (item?.title) {
      crumbs.push({ label: item.title });
    }

    return crumbs;
  });

  readonly starStates = computed(() => {
    const rating = this.product()?.ratingsAverage ?? 0;
    return [1, 2, 3, 4, 5].map((star) => {
      if (rating >= star) {
        return 'full';
      }
      if (rating >= star - 0.5) {
        return 'half';
      }
      return 'empty';
    });
  });

  readonly stockProgress = computed(() => {
    const item = this.product();
    if (!item) {
      return 0;
    }
    const total = item.sold + item.quantity;
    if (total <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((item.sold / total) * 100));
  });

  readonly lineTotal = computed(() => (this.product()?.price ?? 0) * this.quantity());

  readonly reviews = computed(() => this.product()?.reviews ?? []);

  readonly subcategoryLabel = computed(() =>
    (this.product()?.subcategory ?? []).map((sub) => sub.name).join(', '),
  );

  readonly ratingBreakdown = computed(() => {
    const reviews = this.reviews();
    const total = reviews.length;
    return [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((review) => Math.round(review.rating) === star).length;
      const percent = total ? Math.round((count / total) * 100) : 0;
      return { star, count, percent };
    });
  });

  readonly draftRatingLabel = computed(() => {
    const labels: Record<number, string> = {
      1: '1 Star (Poor)',
      2: '2 Stars (Fair)',
      3: '3 Stars (Okay)',
      4: '4 Stars (Good)',
      5: '5 Stars (Excellent)',
    };
    return labels[this.draftRating()] ?? 'Select a rating';
  });

  constructor() {
    effect(() => {
      const images = this.galleryImages();
      if (images.length && !images.includes(this.selectedImage())) {
        this.selectedImage.set(images[0]);
      }
    });

    effect(() => {
      const item = this.product();
      if (!item?.category?._id) {
        this.relatedProducts.set([]);
        return;
      }
      this.loadRelated(item.category._id, item._id);
    });

    effect(() => {
      if (!this.notFound()) {
        return;
      }
      if (this.responseInit) {
        this.responseInit.status = 404;
      }
      this.pageMeta.apply({
        title: 'Page Not Found',
        description: 'The page you requested could not be found on Nexus.',
        robots: 'noindex,follow',
      });
    });

    effect(() => {
      const item = this.product();
      if (!item || item._id !== this.id()) {
        return;
      }
      const description = productMetaDescription(item);
      const origin = this.document.location?.origin ?? '';
      const url = `${origin}/products/${item._id}`;
      const productData: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: item.title,
        description,
        sku: item._id,
        url,
        ...(item.imageCover ? { image: [item.imageCover] } : {}),
        ...(item.brand?.name
          ? { brand: { '@type': 'Brand', name: item.brand.name } }
          : {}),
        ...(item.category?.name ? { category: item.category.name } : {}),
        offers: {
          '@type': 'Offer',
          url,
          priceCurrency: 'EGP',
          price: item.price,
          availability:
            item.quantity > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
        },
      };

      if (item.ratingsQuantity > 0 && item.ratingsAverage > 0) {
        productData['aggregateRating'] = {
          '@type': 'AggregateRating',
          ratingValue: item.ratingsAverage,
          reviewCount: item.ratingsQuantity,
          bestRating: 5,
          worstRating: 1,
        };
      }

      const crumbs = this.breadcrumbItems();
      const breadcrumbData = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((crumb, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: crumb.label,
          ...(crumb.path
            ? { item: `${origin}${crumb.path}` }
            : index === crumbs.length - 1
              ? { item: url }
              : {}),
        })),
      };

      this.pageMeta.apply({
        title: item.title,
        description,
        image: item.imageCover,
        type: 'product',
        structuredData: [productData, breadcrumbData],
      });
    });
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      if (!id) {
        return;
      }
      this.quantity.set(1);
      this.selectedImage.set('');
      this.closeZoom();
      this.writeReviewOpen.set(false);
      this.cartAlertVisible.set(false);
      this.draftRating.set(4);
      this.draftComment.set('');
      this.reviewError.set(null);
      this.reviewSuccess.set(null);
      this.productService.getProductById(id);
    });
  }

  openZoom(): void {
    if (!this.activeImage()) {
      return;
    }
    this.zoomOpen.set(true);
    this.setBodyScrollLocked(true);
  }

  closeZoom(): void {
    this.zoomOpen.set(false);
    this.setBodyScrollLocked(false);
  }

  @HostListener('document:keydown', ['$event'])
  onZoomKeydown(event: KeyboardEvent): void {
    if (!this.zoomOpen()) {
      return;
    }
    if (event.key === 'Escape') {
      this.closeZoom();
    } else if (event.key === 'ArrowLeft') {
      this.prevImage();
    } else if (event.key === 'ArrowRight') {
      this.nextImage();
    }
  }

  private setBodyScrollLocked(locked: boolean): void {
    if (isPlatformBrowser(this.platformId)) {
      document.body.style.overflow = locked ? 'hidden' : '';
    }
  }

  selectImage(url: string): void {
    this.selectedImage.set(url);
  }

  prevImage(): void {
    const images = this.galleryImages();
    if (images.length < 2) {
      return;
    }
    const current = this.activeImageIndex();
    const next = current === 0 ? images.length - 1 : current - 1;
    this.selectedImage.set(images[next]);
  }

  nextImage(): void {
    const images = this.galleryImages();
    if (images.length < 2) {
      return;
    }
    const current = this.activeImageIndex();
    const next = current === images.length - 1 ? 0 : current + 1;
    this.selectedImage.set(images[next]);
  }

  decreaseQty(): void {
    this.quantity.update((value) => Math.max(1, value - 1));
  }

  increaseQty(): void {
    const max = this.product()?.quantity ?? 1;
    this.quantity.update((value) => Math.min(max, value + 1));
  }

  onQtyInput(value: string): void {
    const max = this.product()?.quantity ?? 1;
    const next = Number(value);
    if (!Number.isFinite(next)) {
      this.quantity.set(1);
      return;
    }
    this.quantity.set(Math.min(max, Math.max(1, Math.floor(next))));
  }

  toggleWishlist(): void {
    const item = this.product();
    const productId = item?._id || item?.id || this.id();
    if (productId) {
      this.wishlistService.toggle(productId);
    }
  }

  toggleWriteReview(): void {
    this.writeReviewOpen.update((open) => !open);
  }

  setDraftRating(rating: number): void {
    this.draftRating.set(rating);
  }

  onAddToCart(): void {
    const item = this.product();
    if (!item) {
      return;
    }
    this.cartService.addToCart(item._id, this.quantity());
    this.cartAlertVisible.set(true);
    window.setTimeout(() => this.cartAlertVisible.set(false), 3200);
  }

  onBuyNow(): void {
    this.onAddToCart();
  }

  addRelatedToCart(productId: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.cartService.addToCart(productId);
  }

  submitReview(): void {
    if (this.reviewSubmitting()) {
      return;
    }

    const productId = this.product()?._id || this.id();
    if (!productId) {
      return;
    }

    if (!this.authService.isAuthenticated()) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }

    const comment = this.draftComment().trim();
    this.reviewSuccess.set(null);
    if (!comment) {
      this.reviewError.set('Write a comment before submitting your review.');
      return;
    }

    this.reviewSubmitting.set(true);
    this.reviewError.set(null);

    this.http
      .post<ReviewMutationResponse>(
        `${environment.apiUrl}${API_ENDPOINTS.reviews.byProduct(productId)}`,
        { review: comment, rating: this.draftRating() },
        { headers: new HttpHeaders({ token: this.authService.token() ?? '' }) },
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError((err: unknown) => {
          this.reviewError.set(this.readReviewError(err));
          return of(null);
        }),
      )
      .subscribe((response) => {
        this.reviewSubmitting.set(false);
        if (!response) {
          return;
        }
        this.writeReviewOpen.set(false);
        this.draftComment.set('');
        this.draftRating.set(4);
        this.reviewSuccess.set('Your review was submitted.');
        if (this.id() === productId) {
          this.productService.getProductById(productId);
        }
      });
  }

  private readReviewError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as
        | { message?: string; errors?: { msg?: string } | { msg?: string }[] }
        | string
        | null;
      if (typeof body === 'string' && body.trim()) {
        return body;
      }
      if (body && typeof body === 'object') {
        const errors = body.errors;
        const validation = Array.isArray(errors) ? errors[0]?.msg : errors?.msg;
        return validation ?? body.message ?? 'Failed to submit review';
      }
    }
    return 'Failed to submit review';
  }

  private loadRelated(categoryId: string, productId: string): void {
    const params = new HttpParams()
      .set('limit', 8)
      .append('category[in]', categoryId);

    this.http
      .get<Products>(`${environment.apiUrl}${API_ENDPOINTS.products.list}`, { params })
      .pipe(catchError(() => of(null)))
      .subscribe((response) => {
        if (!response) {
          this.relatedProducts.set([]);
          return;
        }
        this.relatedProducts.set(
          response.data.filter((item) => item._id !== productId).slice(0, 4),
        );
      });
  }
}

const SPECIFICATION_LABEL =
  /\b(Material|Colour Name|Department|Material Composition|ShellFabric\d*|Sole Material|Item Pack Quantity|Model Number|Screen size|Processor Information)\b/i;

function productMetaDescription(item: Product): string {
  const description = (item.description ?? '').replace(/\s+/g, ' ').trim();
  if (description && !SPECIFICATION_LABEL.test(description)) {
    return description;
  }

  const brand = item.brand?.name ? ` by ${item.brand.name}` : '';
  const category = item.category?.name ? ` in ${item.category.name}` : '';
  const price = Number.isFinite(item.price) ? ` for ${item.price} EGP` : '';
  return `Shop ${item.title}${brand}${category} on Nexus${price}. View the price, photos, and reviews.`;
}
