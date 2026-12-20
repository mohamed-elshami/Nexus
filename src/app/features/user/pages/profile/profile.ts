import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BreadcrumbItem } from '../../../../shared/components/breadcrumbs/breadcrumb.model';
import { Breadcrumbs } from '../../../../shared/components/breadcrumbs/breadcrumbs';
import { AuthService } from '../../../auth/services/auth.service';
import { Address } from '../../models/address.model';
import { UserService } from '../../services/user.service';
import { WishlistService } from '../../../wishlist/services/wishlist.service';

const CITIES = [
  'Cairo',
  'Giza',
  'Alexandria',
  '6th of October',
  'New Cairo',
  'Mansoura',
  'Other',
] as const;

@Component({
  selector: 'app-profile',
  imports: [Breadcrumbs, ReactiveFormsModule, RouterLink],
  templateUrl: './profile.html',
})
export class Profile implements OnInit {
  private readonly userService = inject(UserService);
  private readonly wishlistService = inject(WishlistService);
  private readonly authService = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly user = this.userService.user;
  readonly addresses = this.userService.addresses;
  readonly loading = this.userService.loading;
  readonly addressesLoading = this.userService.addressesLoading;
  readonly error = this.userService.error;
  readonly errorField = this.userService.errorField;
  readonly message = this.userService.message;
  readonly pending = this.userService.profilePending;
  readonly statusScope = this.userService.statusScope;
  readonly isAuthenticated = this.authService.isAuthenticated;
  readonly serverField = signal<string | null>(null);

  readonly cities = CITIES;
  readonly activeSection = signal<'profile' | 'addresses'>('profile');
  readonly addressModalOpen = signal(false);
  readonly editingAddressId = signal<string | null>(null);
  readonly profileSubmitted = signal(false);
  readonly passwordSubmitted = signal(false);
  readonly addressSubmitted = signal(false);
  readonly showCurrentPassword = signal(false);
  readonly showNewPassword = signal(false);
  readonly showConfirmPassword = signal(false);
  readonly passwordStrength = signal(0);

  readonly breadcrumbItems: BreadcrumbItem[] = [
    { label: 'Home', path: '/' },
    { label: 'My Account' },
    { label: 'Profile & Addresses' },
  ];

  readonly userInitial = computed(() => {
    const name = this.user()?.name?.trim();
    return name ? name.charAt(0).toUpperCase() : '?';
  });

  readonly wishlistCount = this.wishlistService.count;
  readonly addressCount = computed(() => this.addresses().length);

  readonly passwordStrengthLabel = computed(() => {
    const score = this.passwordStrength();
    if (score >= 4) {
      return 'Excellent';
    }
    if (score === 3) {
      return 'Strong';
    }
    if (score === 2) {
      return 'Fair';
    }
    if (score === 1) {
      return 'Weak';
    }
    return 'Too short';
  });

  readonly profileForm = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(/^01[0125][0-9]{8}$/)]],
  });

  readonly passwordForm = this.formBuilder.nonNullable.group({
    currentPassword: ['', [Validators.required, Validators.minLength(6)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    rePassword: ['', [Validators.required]],
  });

  readonly addressForm = this.formBuilder.nonNullable.group({
    name: ['Home', [Validators.required]],
    details: ['', [Validators.required, Validators.minLength(5)]],
    phone: ['', [Validators.required, Validators.pattern(/^01[0125][0-9]{8}$/)]],
    city: ['Cairo', [Validators.required]],
  });

  constructor() {
    this.userService.clearStatus();

    effect(() => {
      const account = this.user();
      if (!account) {
        return;
      }
      this.profileForm.patchValue(
        {
          name: account.name ?? '',
          email: account.email ?? '',
          phone: account.phone ?? '',
        },
        { emitEvent: false },
      );
    });

    effect(() => {
      // The token cookie is only readable in the browser. Redirecting on the
      // server would send a signed-in visitor to /login, and login would then
      // send that visitor home.
      if (!isPlatformBrowser(this.platformId) || this.isAuthenticated()) {
        return;
      }
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url },
      });
    });

    effect(() => {
      if (this.message() && this.addressModalOpen()) {
        this.closeAddressModal();
      }
    });

    effect(() => {
      const message = this.error();
      const scope = this.statusScope();
      const param = this.errorField();
      if (!message || !scope) {
        this.serverField.set(null);
        return;
      }

      const field = resolveServerField(scope, param, message);
      this.serverField.set(field);
      if (!field) {
        return;
      }

      this.applyServerFieldError(scope, field, message);
      this.focusServerField(scope, field);
    });

    this.passwordForm.controls.password.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.passwordStrength.set(scorePassword(value)));
  }

  ngOnInit(): void {
    this.userService.getAddresses();
    this.userService.loadCurrentUser();

    this.route.fragment.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((fragment) => {
      if (fragment === 'addresses') {
        this.activeSection.set('addresses');
        this.scrollToSection('addresses');
        return;
      }
      if (fragment === 'profile') {
        this.activeSection.set('profile');
        this.scrollToSection('profile');
      }
    });
  }

  showProfileError(controlName: 'name' | 'email' | 'phone'): boolean {
    if (this.serverField() === controlName && this.statusScope() === 'profile') {
      return true;
    }
    const control = this.profileForm.controls[controlName];
    return control.invalid && (control.touched || this.profileSubmitted());
  }

  showPasswordError(controlName: 'currentPassword' | 'password' | 'rePassword'): boolean {
    if (this.serverField() === controlName && this.statusScope() === 'password') {
      return true;
    }
    const control = this.passwordForm.controls[controlName];
    return control.invalid && (control.touched || this.passwordSubmitted());
  }

  showAddressError(controlName: 'name' | 'details' | 'phone' | 'city'): boolean {
    if (this.serverField() === controlName && this.statusScope() === 'address') {
      return true;
    }
    const control = this.addressForm.controls[controlName];
    return control.invalid && (control.touched || this.addressSubmitted());
  }

  profileFieldMessage(controlName: 'name' | 'email' | 'phone'): string {
    if (this.serverField() === controlName && this.statusScope() === 'profile' && this.error()) {
      return this.error()!;
    }
    const control = this.profileForm.controls[controlName];
    if (control.hasError('required')) {
      return controlName === 'email' ? 'Email address is required.' : 'This field is required.';
    }
    if (control.hasError('email')) {
      return 'Enter a valid email address.';
    }
    if (control.hasError('pattern')) {
      return 'Enter a valid Egyptian mobile number.';
    }
    if (control.hasError('minlength')) {
      return 'Enter your full name.';
    }
    return 'Check this field.';
  }

  passwordFieldMessage(controlName: 'currentPassword' | 'password' | 'rePassword'): string {
    if (this.serverField() === controlName && this.statusScope() === 'password' && this.error()) {
      return this.error()!;
    }
    if (controlName === 'rePassword' && this.passwordsMismatch()) {
      return 'Passwords do not match.';
    }
    if (controlName === 'password') {
      return 'Password must be at least 6 characters.';
    }
    return 'Current password is required.';
  }

  addressFieldMessage(controlName: 'name' | 'details' | 'phone' | 'city'): string {
    if (this.serverField() === controlName && this.statusScope() === 'address' && this.error()) {
      return this.error()!;
    }
    if (controlName === 'phone') {
      return 'Enter a valid Egyptian mobile number.';
    }
    if (controlName === 'details') {
      return 'Enter the full street and building details.';
    }
    return 'Check this field.';
  }

  passwordsMismatch(): boolean {
    const { password, rePassword } = this.passwordForm.getRawValue();
    return Boolean(rePassword) && password !== rePassword;
  }

  goToSection(section: 'profile' | 'addresses'): void {
    this.activeSection.set(section);
    void this.router.navigate([], {
      fragment: section,
      replaceUrl: true,
      queryParamsHandling: 'preserve',
    });
    this.scrollToSection(section);
  }

  onSaveProfile(event: Event): void {
    event.preventDefault();
    this.profileSubmitted.set(true);
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.clearServerControlErrors(this.profileForm);
    this.userService.clearStatus();
    this.userService.updateLoggedUser(this.profileForm.getRawValue());
  }

  onResetProfile(): void {
    const account = this.user();
    if (!account) {
      return;
    }
    this.profileSubmitted.set(false);
    this.profileForm.reset({
      name: account.name ?? '',
      email: account.email ?? '',
      phone: account.phone ?? '',
    });
  }

  onUpdatePassword(event: Event): void {
    event.preventDefault();
    this.passwordSubmitted.set(true);
    if (this.passwordForm.invalid || this.passwordsMismatch()) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.clearServerControlErrors(this.passwordForm);
    this.userService.clearStatus();
    this.userService.updateLoggedUserPassword(this.passwordForm.getRawValue());
  }

  openAddressModal(address?: Address): void {
    this.userService.clearStatus();
    this.addressSubmitted.set(false);
    this.editingAddressId.set(address?._id ?? null);

    if (address) {
      const label = normalizeAddressLabel(address.name);
      const city = this.cities.includes(address.city as (typeof CITIES)[number])
        ? address.city
        : 'Other';
      this.addressForm.reset({
        name: label,
        details: address.details ?? '',
        phone: address.phone ?? '',
        city,
      });
    } else {
      this.addressForm.reset({
        name: 'Home',
        details: '',
        phone: this.user()?.phone ?? '',
        city: 'Cairo',
      });
    }

    this.addressModalOpen.set(true);
  }

  closeAddressModal(): void {
    this.addressModalOpen.set(false);
    this.addressSubmitted.set(false);
    this.editingAddressId.set(null);
  }

  onSaveAddress(event: Event): void {
    event.preventDefault();
    this.addressSubmitted.set(true);
    if (this.addressForm.invalid) {
      this.addressForm.markAllAsTouched();
      return;
    }

    const payload = this.addressForm.getRawValue();
    const editingId = this.editingAddressId();
    this.clearServerControlErrors(this.addressForm);
    this.userService.clearStatus();

    if (editingId) {
      this.userService.updateAddress(editingId, payload);
      return;
    }

    this.userService.addAddress(payload);
  }

  onRemoveAddress(address: Address): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const confirmed = window.confirm(`Remove “${address.name}” from your saved addresses?`);
    if (!confirmed) {
      return;
    }
    this.userService.clearStatus();
    this.userService.removeAddress(address._id);
  }

  addressIcon(name: string): string {
    const label = name.toLowerCase();
    if (label.includes('work') || label.includes('office')) {
      return 'business';
    }
    if (label.includes('home')) {
      return 'home';
    }
    return 'location_on';
  }

  private clearServerControlErrors(group: FormGroup): void {
    Object.values(group.controls).forEach((control) => {
      const errors = control.errors;
      if (!errors?.['server']) {
        return;
      }
      const { server: _server, ...rest } = errors;
      control.setErrors(Object.keys(rest).length ? rest : null);
    });
  }

  private applyServerFieldError(
    scope: 'profile' | 'password' | 'address',
    field: string,
    message: string,
  ): void {
    const control =
      scope === 'profile'
        ? this.profileForm.get(field)
        : scope === 'password'
          ? this.passwordForm.get(field)
          : this.addressForm.get(field);

    if (!control) {
      return;
    }

    control.setErrors({ ...(control.errors ?? {}), server: message });
    control.markAsTouched();
  }

  private focusServerField(scope: 'profile' | 'password' | 'address', field: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const idMap: Record<string, string> = {
      name: scope === 'address' ? 'addrLabel' : 'fullName',
      email: 'userEmail',
      phone: scope === 'address' ? 'addrPhone' : 'userPhone',
      currentPassword: 'currentPassword',
      password: 'newPassword',
      rePassword: 'confirmPassword',
      details: 'addrDetails',
      city: 'addrCity',
    };

    const elementId = idMap[field];
    if (!elementId) {
      return;
    }

    window.setTimeout(() => {
      const input = document.getElementById(elementId) as HTMLInputElement | null;
      input?.focus();
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
  }

  private scrollToSection(section: 'profile' | 'addresses'): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    window.setTimeout(() => {
      document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }
}

function normalizeAddressLabel(name: string): string {
  const value = name.trim().toLowerCase();
  if (value.includes('work') || value.includes('office')) {
    return 'Work';
  }
  if (value.includes('home')) {
    return 'Home';
  }
  if (value.includes('other') || value.includes('parent')) {
    return 'Other';
  }
  return name.trim() || 'Home';
}

function resolveServerField(
  scope: 'profile' | 'password' | 'address',
  param: string | null,
  message: string,
): string | null {
  if (!param) {
    if (scope === 'password' && /current password/i.test(message)) {
      return 'currentPassword';
    }
    return null;
  }

  if (scope === 'password') {
    if (param === 'currentPassword' || /current password/i.test(message)) {
      return 'currentPassword';
    }
    if (param === 'rePassword' || param === 'passwordConfirm') {
      return 'rePassword';
    }
    if (param === 'password' || param === 'newPassword') {
      return /current password/i.test(message) ? 'currentPassword' : 'password';
    }
  }

  if (scope === 'profile' && ['name', 'email', 'phone'].includes(param)) {
    return param;
  }

  if (scope === 'address') {
    if (param === 'alias') {
      return 'name';
    }
    if (['name', 'details', 'phone', 'city'].includes(param)) {
      return param;
    }
  }

  return param;
}

function scorePassword(value: string): number {
  let score = 0;
  if (value.length >= 8) {
    score += 1;
  }
  if (/[A-Z]/.test(value)) {
    score += 1;
  }
  if (/\d/.test(value)) {
    score += 1;
  }
  if (/[^A-Za-z0-9]/.test(value)) {
    score += 1;
  }
  return score;
}
