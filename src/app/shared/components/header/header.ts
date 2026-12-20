import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  PLATFORM_ID,
  viewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../../features/auth/services/auth.service';
import { CartService } from '../../../features/cart/services/cart.service';
import { CategoryService } from '../../../features/categories/services/category.service';
import { UserService } from '../../../features/user/services/user.service';
import { WishlistService } from '../../../features/wishlist/services/wishlist.service';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, DecimalPipe],
  templateUrl: './header.html',
})
export class Header implements OnInit {
  private readonly categoryService = inject(CategoryService);
  private readonly authService = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly cartService = inject(CartService);
  private readonly wishlistService = inject(WishlistService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly categories = this.categoryService.categories;
  readonly user = this.userService.user;
  readonly isAuthenticated = this.authService.isAuthenticated;
  readonly cartItemCount = this.cartService.numOfCartItems;
  readonly cartTotal = this.cartService.totalCartPrice;
  readonly wishlistCount = this.wishlistService.count;
  readonly menuOpen = signal(false);
  readonly categoryMenuOpen = signal(false);
  readonly userMenuOpen = signal(false);
  readonly selectedCategoryId = signal<string | null>(null);
  readonly searchTerm = signal('');
  private readonly desktopSearch = viewChild<ElementRef<HTMLInputElement>>('desktopSearch');

  readonly userInitial = computed(() => {
    const name = this.user()?.name?.trim();
    return name ? name.charAt(0).toUpperCase() : '';
  });

  readonly selectedCategoryLabel = computed(() => {
    const id = this.selectedCategoryId();
    if (!id) {
      return 'All Categories';
    }
    return this.categories().find((category) => category._id === id)?.name ?? 'All Categories';
  });

  readonly navLinks = computed(() => {
    const links = [
      { label: 'Home', path: '/', icon: 'home' },
      { label: 'Categories', path: '/categories', icon: 'grid_view' },
      { label: 'Products', path: '/products', icon: 'inventory_2' },
      { label: 'Brands', path: '/brands', icon: 'storefront' },
    ];

    if (this.isAuthenticated()) {
      links.push({ label: 'Orders', path: '/orders', icon: 'package_2' });
    }

    return links;
  });

  constructor() {
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      document.body.style.overflow = this.menuOpen() ? 'hidden' : '';
    });

    this.destroyRef.onDestroy(() => {
      if (isPlatformBrowser(this.platformId)) {
        document.body.style.overflow = '';
      }
    });

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.userMenuOpen.set(false);
        this.syncSelectedCategoryFromUrl();
        this.syncSearchFromUrl();
      });
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      const input = this.desktopSearch()?.nativeElement;
      if (!input || !isPlatformBrowser(this.platformId) || input.offsetParent === null) {
        return;
      }
      event.preventDefault();
      input.focus();
      input.select();
    }
  }

  submitSearch(event?: Event): void {
    event?.preventDefault();
    const keyword = this.searchTerm().trim();
    const category = this.selectedCategoryId();
    const queryParams: Record<string, string> = {};
    if (keyword) {
      queryParams['keyword'] = keyword;
    }
    if (category) {
      queryParams['categories'] = category;
    }

    this.closeMenu();
    this.closeCategoryMenu();
    void this.router.navigate(['/products'], { queryParams });
  }

  ngOnInit(): void {
    this.categoryService.getCategories({ limit: 40 });
    this.syncSelectedCategoryFromUrl();
    this.syncSearchFromUrl();
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
    this.closeCategoryMenu();
    this.closeUserMenu();
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  toggleCategoryMenu(): void {
    this.categoryMenuOpen.update((open) => !open);
    this.closeUserMenu();
  }

  toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
    this.closeCategoryMenu();
  }

  closeUserMenu(): void {
    this.userMenuOpen.set(false);
  }

  logout(): void {
    this.authService.logout();
    this.closeMenu();
    this.closeUserMenu();
    void this.router.navigateByUrl('/login');
  }

  closeCategoryMenu(): void {
    this.categoryMenuOpen.set(false);
  }

  selectCategory(id: string | null): void {
    this.selectedCategoryId.set(id);
    this.closeCategoryMenu();
    this.closeMenu();
  }

  selectCategoryChip(id: string): void {
    this.selectedCategoryId.set(id);
    this.closeMenu();

    const tree = this.router.parseUrl(this.router.url);
    const isProducts = tree.root.children['primary']?.segments[0]?.path === 'products';
    const currentParams = isProducts ? { ...tree.queryParams } : {};

    void this.router.navigate(['/products'], {
      queryParams: {
        ...currentParams,
        categories: id,
        page: null,
        subcategory: null,
      },
    });
  }

  onCategoryFocusOut(event: FocusEvent): void {
    this.closeMenuOnFocusOut(event, () => this.closeCategoryMenu());
  }

  onUserMenuFocusOut(event: FocusEvent): void {
    this.closeMenuOnFocusOut(event, () => this.closeUserMenu());
  }

  private closeMenuOnFocusOut(event: FocusEvent, close: () => void): void {
    const container = event.currentTarget as HTMLElement;
    const next = event.relatedTarget as Node | null;
    if (!next || !container.contains(next)) {
      close();
    }
  }

  private syncSearchFromUrl(): void {
    const tree = this.router.parseUrl(this.router.url);
    const isProducts = tree.root.children['primary']?.segments[0]?.path === 'products';
    const keyword = isProducts ? tree.queryParams['keyword'] : null;
    this.searchTerm.set(typeof keyword === 'string' ? keyword : '');
  }

  private syncSelectedCategoryFromUrl(): void {
    const tree = this.router.parseUrl(this.router.url);
    const isProducts = tree.root.children['primary']?.segments[0]?.path === 'products';
    if (!isProducts) {
      return;
    }

    const categories = tree.queryParams['categories'];
    const first = Array.isArray(categories) ? categories[0] : categories;
    this.selectedCategoryId.set(typeof first === 'string' && first ? first : null);
  }
}
