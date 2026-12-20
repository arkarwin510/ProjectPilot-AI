import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

@Component({
  selector: 'pp-reset-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-logo">P</span>
          <span>ProjectPilot AI</span>
        </div>
        <h1 class="auth-title">Set new password</h1>
        <p class="auth-subtitle">All existing sessions will be signed out after reset.</p>

        @if (!token) {
          <div class="alert alert-error">Reset token is missing from the link.</div>
        }
        @if (successMessage()) {
          <div class="alert alert-success" role="status">{{ successMessage() }}</div>
          <a routerLink="/login" class="btn btn-primary" style="width:100%;">Go to sign in</a>
        } @else {
          @if (errorMessage()) {
            <div class="alert alert-error" role="alert">{{ errorMessage() }}</div>
          }

          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label for="newPassword">New password</label>
              <input
                id="newPassword"
                type="password"
                class="input"
                formControlName="newPassword"
                placeholder="At least 8 chars, upper, lower & number"
              />
              @if (form.controls.newPassword.touched && form.controls.newPassword.invalid) {
                <span class="field-error">
                  Must be at least 8 characters with uppercase, lowercase, and a number.
                </span>
              }
            </div>
            <button
              type="submit"
              class="btn btn-primary"
              style="width:100%;"
              [disabled]="submitting() || !token"
            >
              {{ submitting() ? 'Updating...' : 'Update password' }}
            </button>
          </form>
        }
        <p class="auth-footer"><a routerLink="/login">Back to sign in</a></p>
      </div>
    </div>
  `,
})
export class ResetPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  readonly submitting = signal(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    newPassword: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
  });

  submit(): void {
    if (!this.token || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.auth.resetPassword(this.token, this.form.getRawValue().newPassword).subscribe({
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
