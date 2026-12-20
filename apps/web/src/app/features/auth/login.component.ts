import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'pp-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-logo">P</span>
          <span>ProjectPilot AI</span>
        </div>
        <h1 class="auth-title">Welcome back</h1>
        <p class="auth-subtitle">Sign in to your workspace to continue.</p>

        @if (errorMessage()) {
          <div class="alert alert-error" role="alert">{{ errorMessage() }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="email">Work email</label>
            <input
              id="email"
              type="email"
              class="input"
              formControlName="email"
              autocomplete="email"
              [class.invalid]="form.controls.email.touched && form.controls.email.invalid"
              placeholder="name@company.com"
            />
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <span class="field-error">Enter a valid email address.</span>
            }
          </div>

          <div class="field">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <label for="password">Password</label>
              <a routerLink="/forgot-password" style="font-size:12px;">Forgot password?</a>
            </div>
            <input
              id="password"
              type="password"
              class="input"
              formControlName="password"
              autocomplete="current-password"
              [class.invalid]="form.controls.password.touched && form.controls.password.invalid"
              placeholder="Enter your password"
            />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <span class="field-error">Password is required.</span>
            }
          </div>

          <button
            type="submit"
            class="btn btn-primary"
            style="width:100%;margin-top:6px;padding:9px 14px;"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Signing in...' : 'Sign in' }}
          </button>
        </form>

        <p class="auth-footer">
          Don't have an account? <a routerLink="/register">Create account</a>
        </p>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);

    this.auth.login(this.form.getRawValue()).subscribe({
      next: (res) => {
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const target =
          returnUrl && returnUrl.startsWith('/')
            ? returnUrl
            : res.user.organizations.length > 0
              ? '/overview'
              : '/onboarding';
        void this.router.navigateByUrl(target);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err).message);
        this.submitting.set(false);
      },
    });
  }
}
