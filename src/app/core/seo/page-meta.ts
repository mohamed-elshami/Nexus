import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

export type StructuredData = Record<string, unknown>;

export interface PageMetaData {
  title: string;
  description: string;
  image?: string;
  type?: 'website' | 'product';
  robots?: string;
  structuredData?: StructuredData | StructuredData[];
}

const DESCRIPTION_LENGTH = 160;
const STRUCTURED_DATA_ID = 'nexus-structured-data';
const DEFAULT_SHARE_IMAGE = '/nexus-share.png';

@Injectable({
  providedIn: 'root',
})
export class PageMeta {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.applyFromRoute());
  }

  apply(page: PageMetaData): void {
    const documentTitle = page.title ? `${page.title} | Nexus` : 'Nexus';
    const description = clip(page.description);
    const type = page.type ?? 'website';
    const robots = page.robots ?? 'index,follow';

    this.title.setTitle(documentTitle);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ name: 'robots', content: robots });
    this.meta.updateTag({ property: 'og:title', content: documentTitle });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: type });
    this.meta.updateTag({ name: 'twitter:title', content: documentTitle });
    this.meta.updateTag({ name: 'twitter:description', content: description });

    const origin = this.document.location?.origin;
    const href = this.document.location?.href;
    if (href?.startsWith('http')) {
      this.meta.updateTag({ property: 'og:url', content: href });
      this.setCanonical(this.canonicalUrl());
    }

    const image = page.image || (origin ? `${origin}${DEFAULT_SHARE_IMAGE}` : DEFAULT_SHARE_IMAGE);
    this.meta.updateTag({ property: 'og:image', content: image });
    this.meta.updateTag({ name: 'twitter:image', content: image });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    if (!page.image) {
      this.meta.updateTag({ property: 'og:image:width', content: '1200' });
      this.meta.updateTag({ property: 'og:image:height', content: '630' });
      this.meta.updateTag({ property: 'og:image:alt', content: 'Nexus' });
    } else {
      this.meta.removeTag('property="og:image:width"');
      this.meta.removeTag('property="og:image:height"');
      this.meta.updateTag({ property: 'og:image:alt', content: page.title });
    }

    this.setStructuredData(page.structuredData ?? this.defaultStructuredData(page, description));
  }

  private defaultStructuredData(
    page: PageMetaData,
    description: string,
  ): StructuredData | StructuredData[] | undefined {
    if ((page.robots ?? '').includes('noindex')) {
      return undefined;
    }

    const origin = this.document.location?.origin ?? '';
    const path = this.document.location?.pathname ?? '/';
    const website: StructuredData = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Nexus',
      url: `${origin}/`,
      description:
        'Immerse yourself in precision-engineered electronics, flagship smartphones, and runway fashion, with genuine products delivered to your doorstep.',
    };
    const organization: StructuredData = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Nexus',
      url: `${origin}/`,
      logo: `${origin}/nexus-logo.svg`,
    };

    if (path === '/') {
      return [website, organization];
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title ? `${page.title} | Nexus` : 'Nexus',
      description,
      url: `${origin}${path}`,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Nexus',
        url: `${origin}/`,
      },
    };
  }

  private setStructuredData(data: StructuredData | StructuredData[] | undefined): void {
    const head = this.document.head;
    let script = head.querySelector<HTMLScriptElement>(`script#${STRUCTURED_DATA_ID}`);

    if (!data || (Array.isArray(data) && data.length === 0)) {
      script?.remove();
      return;
    }

    if (!script) {
      script = this.document.createElement('script');
      script.id = STRUCTURED_DATA_ID;
      script.type = 'application/ld+json';
      head.appendChild(script);
    }

    const payload = Array.isArray(data)
      ? { '@context': 'https://schema.org', '@graph': data.map(({ '@context': _context, ...item }) => item) }
      : data;
    script.textContent = JSON.stringify(payload).replace(/</g, '\\u003c');
  }

  private canonicalUrl(): string {
    const location = this.document.location;
    const page = new URLSearchParams(location.search).get('page');
    const pageNumber = Number(page);
    const pageQuery =
      page && Number.isInteger(pageNumber) && pageNumber > 1 ? `?page=${pageNumber}` : '';
    return `${location.origin}${location.pathname}${pageQuery}`;
  }

  private setCanonical(href: string): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private applyFromRoute(): void {
    let route = this.router.routerState.snapshot.root;
    let page: PageMetaData | undefined;

    while (route) {
      const data = route.data['pageMeta'] as PageMetaData | undefined;
      if (data) {
        page = data;
      }
      route = route.firstChild as typeof route;
    }

    if (page) {
      this.apply(page);
    }
  }
}

function clip(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= DESCRIPTION_LENGTH) {
    return text;
  }

  const window = text.slice(0, DESCRIPTION_LENGTH);
  const sentenceEnd = Math.max(
    window.lastIndexOf('. '),
    window.lastIndexOf('! '),
    window.lastIndexOf('? '),
  );
  if (sentenceEnd >= 80) {
    return window.slice(0, sentenceEnd + 1);
  }

  const wordEnd = window.lastIndexOf(' ');
  const cut = wordEnd > 0 ? window.slice(0, wordEnd) : window.slice(0, DESCRIPTION_LENGTH - 1);
  return `${cut.replace(/[\s,;:.-]+$/, '')}…`;
}
