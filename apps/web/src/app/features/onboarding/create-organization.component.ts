import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationService } from '../../core/services/organization.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'pp-create-organization',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card" style="max-width:460px;">
        <div class="auth-brand">
          <span class="auth-logo">P</span>
          <span>ProjectPilot AI</span>
        </div>
        <h1 class="auth-title">Create your organization</h1>
        <p class="auth-subtitle">
          Organizations isolate projects, teams, members, budgets, and AI context cleanly.
        </p>

        @if (errorMessage()) {
          <div class="alert alert-error" role="alert">{{ errorMessage() }}</div>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="name">Organization name</label>
            <input
              id="name"
              type="text"
              class="input"
              formControlName="name"
              placeholder="Acme Engineering"
              [class.invalid]="form.controls.name.touched && form.controls.name.invalid"
            />
            @if (form.controls.name.touched && form.controls.name.invalid) {
              <span class="field-error">Organization name must be at least 2 characters.</span>
            }
          </div>

          <div class="field">
            <label for="slug">Workspace slug (optional)</label>
            <input
              id="slug"
              type="text"
              class="input mono"
              formControlName="slug"
              placeholder="acme-engineering"
            />
            <span class="field-hint">Lowercase letters, numbers, and hyphens only.</span>
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="currency">Default currency</label>
              <select id="currency" class="select" formControlName="defaultCurrency">
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="SGD">SGD</option>
                <option value="JPY">JPY</option>
              </select>
            </div>
            <div class="field">
              <label for="timezone">Timezone</label>
              <input id="timezone" type="text" class="input" formControlName="defaultTimezone" />
            </div>
          </div>

          <div class="field">
            <label for="description">Description (optional)</label>
            <textarea
              id="description"
              rows="2"
              class="textarea"
              formControlName="description"
              placeholder="What does your team build?"
            ></textarea>
          </div>

          <button
            type="submit"
            class="btn btn-primary"
            style="width:100%;"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Creating workspace...' : 'Create organization' }}
          </button>
        </form>

        @if (auth.organizations().length > 0) {
          <p class="auth-footer"><a routerLink="/overview">Back to workspace</a></p>
        }
      </div>
    </div>
  `,
})
export class CreateOrganizationComponent {
  readonly auth = inject(AuthService);
  private readonly orgs = inject(OrganizationService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    slug: ['', [Validators.pattern(/^([a-z0-9]+(?:-[a-z0-9]+)*)?$/)]],
    defaultCurrency: ['USD', [Validators.required]],
    defaultTimezone: [Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'],
    description: [''],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);

    const raw = this.form.getRawValue();
    this.orgs
      .create({
        name: raw.name,
        slug: raw.slug || undefined,
        description: raw.description || undefined,
        defaultCurrency: raw.defaultCurrency,
        defaultTimezone: raw.defaultTimezone || 'UTC',
      })
      .subscribe({
        next: (created) => {
          this.auth.setActiveOrg(created.id);
          this.auth.reloadProfile().subscribe(() => {
            this.toast.success(`Workspace "${created.name}" created.`);
            void this.router.navigate(['/overview']);
          });
        },
        error: (err) => {
          this.errorMessage.set(extractErrorMessage(err).message);
          this.submitting.set(false);
        },
      });
  }
}
