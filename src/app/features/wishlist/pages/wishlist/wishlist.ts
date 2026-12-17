import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';

@Component({
  selector: 'app-wishlist',
  imports: [Breadcrumbs, RouterLink],
  templateUrl: './wishlist.html',
})
export class Wishlist {
  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Wishlist', path: '/wishlist' },
  ];
}
