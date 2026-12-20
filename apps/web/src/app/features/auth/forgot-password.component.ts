import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'pp-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-logo">P</span>
          <span>ProjectPilot AI</span>
        </div>
        <h1 class="auth-title">Reset password</h1>
        <p class="auth-subtitle">Enter your email and we will send a single-use reset link.</p>

        @if (successMessage()) {
          <div class="alert alert-success" role="status">{{ successMessage() }}</div>
        }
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
              placeholder="name@company.com"
            />
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <span class="field-error">Enter a valid email address.</span>
            }
          </div>

          <button
            type="submit"
            class="btn btn-primary"
            style="width:100%;"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Sending...' : 'Send reset link' }}
          </button>
        </form>

        <p class="auth-footer">
          <a routerLink="/login">Back to sign in</a>
        </p>
      </div>
    </div>
  `,
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  readonly submitting = signal(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.auth.requestPasswordReset(this.form.getRawValue().email).subscribe({
      next: (res) => {
        this.successMessage.set(res.message);
        this.submitting.set(false);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err).message);
        this.submitting.set(false);
      },
    });
  }
}
