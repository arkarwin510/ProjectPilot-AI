import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

@Component({
  selector: 'pp-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-logo">P</span>
          <span>ProjectPilot AI</span>
        </div>
        <h1 class="auth-title">Create your account</h1>
        <p class="auth-subtitle">Start managing projects with an AI-ready workspace.</p>

        @if (errorMessage()) {
          <div class="alert alert-error" role="alert">{{ errorMessage() }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="fullName">Full name</label>
            <input
              id="fullName"
              type="text"
              class="input"
              formControlName="fullName"
              [class.invalid]="form.controls.fullName.touched && form.controls.fullName.invalid"
              placeholder="Maya Lin"
            />
            @if (form.controls.fullName.touched && form.controls.fullName.invalid) {
              <span class="field-error">Enter your full name (at least 2 characters).</span>
            }
          </div>

          <div class="field">
            <label for="email">Work email</label>
            <input
              id="email"
              type="email"
              class="input"
              formControlName="email"
              autocomplete="email"
              [class.invalid]="form.controls.email.touched && form.controls.email.invalid"
              placeholder="maya@company.com"
            />
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <span class="field-error">Enter a valid email address.</span>
            }
          </div>

          <div class="field">
            <label for="jobTitle">Job title (optional)</label>
            <input
              id="jobTitle"
              type="text"
              class="input"
              formControlName="jobTitle"
              placeholder="Engineering Manager"
            />
          </div>

          <div class="field">
            <label for="password">Password</label>
            <input
              id="password"
              type="password"
              class="input"
              formControlName="password"
              autocomplete="new-password"
              [class.invalid]="form.controls.password.touched && form.controls.password.invalid"
              placeholder="At least 8 chars, upper, lower & number"
            />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <span class="field-error">
                Must be at least 8 characters with uppercase, lowercase, and a number.
              </span>
            }
          </div>

          <button
            type="submit"
            class="btn btn-primary"
            style="width:100%;margin-top:6px;padding:9px 14px;"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Creating account...' : 'Create account' }}
          </button>
        </form>

        <p class="auth-footer">
          Already have an account? <a routerLink="/login">Sign in</a>
        </p>
      </div>
    </div>
  `,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    jobTitle: [''],
    password: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);

    const raw = this.form.getRawValue();
    this.auth
      .register({
        fullName: raw.fullName,
        email: raw.email,
        password: raw.password,
        jobTitle: raw.jobTitle || undefined,
      })
      .subscribe({
        next: () => {
          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
          void this.router.navigateByUrl(
            returnUrl && returnUrl.startsWith('/') ? returnUrl : '/onboarding',
          );
        },
        error: (err) => {
          this.errorMessage.set(extractErrorMessage(err).message);
          this.submitting.set(false);
        },
      });
  }
}
