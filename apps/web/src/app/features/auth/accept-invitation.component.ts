import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationService } from '../../core/services/organization.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'pp-accept-invitation',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-brand">
          <span class="auth-logo">P</span>
          <span>ProjectPilot AI</span>
        </div>
        <h1 class="auth-title">Organization Invitation</h1>

        @if (!token) {
          <div class="alert alert-error">Invitation token is missing from this link.</div>
        } @else if (loading()) {
          <p class="auth-subtitle">Checking your session...</p>
        } @else if (!auth.isAuthenticated()) {
          <p class="auth-subtitle">
            Sign in or create an account using the invited email to accept.
          </p>
          <div style="display:flex;gap:8px;">
            <a
              routerLink="/login"
              [queryParams]="{ returnUrl: currentUrl }"
              class="btn btn-primary"
              style="flex:1;"
            >
              Sign in
            </a>
            <a
              routerLink="/register"
              [queryParams]="{ returnUrl: currentUrl }"
              class="btn btn-secondary"
              style="flex:1;"
            >
              Create account
            </a>
          </div>
        } @else {
          <p class="auth-subtitle">
            Signed in as <strong>{{ auth.user()?.email }}</strong>. Click below to join the
            organization.
          </p>
          @if (errorMessage()) {
            <div class="alert alert-error" role="alert">{{ errorMessage() }}</div>
          }
          <button
            type="button"
            class="btn btn-primary"
            style="width:100%;"
            [disabled]="submitting()"
            (click)="accept()"
          >
            {{ submitting() ? 'Joining...' : 'Accept invitation' }}
          </button>
        }
      </div>
    </div>
  `,
})
export class AcceptInvitationComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly orgs = inject(OrganizationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  readonly currentUrl = `/invitations/accept?token=${encodeURIComponent(this.token)}`;
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.auth.ensureInitialized();
    this.loading.set(false);
  }

  accept(): void {
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.orgs.acceptInvitation(this.token).subscribe({
      next: (membership) => {
        this.auth.setActiveOrg(membership.organizationId);
        this.auth.reloadProfile().subscribe(() => {
          this.toast.success(`Joined ${membership.name}.`);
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
