import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

interface FooterLink {
  label: string;
  path: string;
  fragment?: string;
}

interface FooterLinkSection {
  title: string;
  links: FooterLink[];
}

@Component({
  selector: 'app-footer',
  imports: [RouterLink, FormsModule],
  templateUrl: './footer.html',
})
export class Footer {
  readonly newsletterEmail = signal('');
  readonly newsletterMessage = signal<string | null>(null);
  readonly newsletterError = signal(false);

  joinNewsletter(event: Event): void {
    event.preventDefault();
    const email = this.newsletterEmail().trim();

    if (!email) {
      this.newsletterError.set(true);
      this.newsletterMessage.set('Enter your email address.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.newsletterError.set(true);
      this.newsletterMessage.set('Enter a valid email address.');
      return;
    }

    this.newsletterError.set(false);
    this.newsletterMessage.set(
      'Newsletter signup is not available yet, so this email was not subscribed.',
    );
  }

  readonly linkSections: FooterLinkSection[] = [
    {
      title: 'Shopping Categories',
      links: [
        { label: 'Electronics & Audio', path: '/categories' },
        { label: 'Smartphones & Tech', path: '/categories' },
        { label: 'Lifestyle & Fashion', path: '/categories' },
        { label: 'Home Appliances', path: '/categories' },
        { label: 'Books & Culture', path: '/categories' },
      ],
    },
    {
      title: 'Customer Care',
      links: [
        { label: 'Track Your Package', path: '/orders' },
        { label: 'Returns & Refunds', path: '/help', fragment: 'returns' },
        { label: 'Shipping Rates & Policies', path: '/help', fragment: 'shipping' },
        { label: 'Help Center / FAQs', path: '/help', fragment: 'faq' },
        { label: 'Contact Support', path: '/help', fragment: 'contact' },
      ],
    },
    {
      title: 'Account & Nexus+',
      links: [
        { label: 'My Profile', path: '/profile' },
        { label: 'Delivery Addresses', path: '/profile', fragment: 'addresses' },
        { label: 'Order Archives', path: '/orders' },
        { label: 'Nexus Member Club', path: '/help', fragment: 'membership' },
        { label: 'Terms of Service', path: '/terms' },
      ],
    },
  ];
}
