import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';

@Component({
  selector: 'app-help',
  imports: [Breadcrumbs, RouterLink],
  templateUrl: './help.html',
})
export class Help {
  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'Help Center', path: '/help' },
  ];

  readonly faqs = [
    {
      question: 'How do I track my order?',
      answer:
        'Sign in and open Order history. Each order shows its payment status, delivery status, items, and shipping address.',
    },
    {
      question: 'Which payment methods can I use?',
      answer: 'Checkout accepts cash on delivery and card payment.',
    },
    {
      question: 'How do I apply a coupon?',
      answer:
        'Enter the coupon code in the order summary on the shopping bag or at checkout, then choose Apply.',
    },
    {
      question: 'Where can I change my delivery address?',
      answer: 'Open your profile and go to the saved addresses section to add, edit, or remove an address.',
    },
    {
      question: 'Do I need an account to save products?',
      answer: 'Sign in to add products to your wishlist and to use the shopping bag and checkout.',
    },
  ];
}
