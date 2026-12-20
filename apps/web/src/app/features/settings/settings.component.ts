import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import {
  AIProviderPreference,
  AuditLogDto,
  InvitationDto,
  ORG_ROLES,
  OrganizationDetailDto,
  OrganizationMemberDto,
  OrgRole,
  ROLE_LABELS,
  SessionDto,
  ThemePreference,
} from '../../core/models/contracts';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationService } from '../../core/services/organization.service';
import { ToastService } from '../../core/services/toast.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog.component';

type SettingsTab = 'profile' | 'security' | 'organization' | 'members' | 'audit';

@Component({
  selector: 'pp-settings',
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, BadgeComponent, ConfirmDialogComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Settings</h1>
        <p class="page-subtitle">
          Manage your account, sessions, organization, members, and audit trail.
        </p>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button
        type="button"
        class="tab"
        [class.active]="tab() === 'profile'"
        (click)="selectTab('profile')"
      >
        Profile
      </button>
      <button
        type="button"
        class="tab"
        [class.active]="tab() === 'security'"
        (click)="selectTab('security')"
      >
        Security & Sessions
      </button>
      <button
        type="button"
        class="tab"
        [class.active]="tab() === 'organization'"
        (click)="selectTab('organization')"
      >
        Organization
      </button>
      <button
        type="button"
        class="tab"
        [class.active]="tab() === 'members'"
        (click)="selectTab('members')"
      >
        Members & Invites
      </button>
      @if (auth.hasPermission('org:audit:read')) {
        <button
          type="button"
          class="tab"
          [class.active]="tab() === 'audit'"
          (click)="selectTab('audit')"
        >
          Audit Logs
        </button>
      }
    </div>

    @switch (tab()) {
      @case ('profile') {
        <div class="card" style="max-width:600px;">
          <div class="card-header">
            <div>
              <h2 class="card-title">Your Profile</h2>
              <p class="card-subtitle">{{ auth.user()?.email }}</p>
            </div>
          </div>
          <form [formGroup]="profileForm" (ngSubmit)="saveProfile()" novalidate>
            <div class="field">
              <label for="pf-name">Full name</label>
              <input id="pf-name" type="text" class="input" formControlName="fullName" />
            </div>
            <div class="field">
              <label for="pf-title">Job title</label>
              <input id="pf-title" type="text" class="input" formControlName="jobTitle" />
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="pf-tz">Timezone</label>
                <input id="pf-tz" type="text" class="input" formControlName="timezone" />
              </div>
              <div class="field">
                <label for="pf-theme">Theme preference</label>
                <select id="pf-theme" class="select" formControlName="theme">
                  <option value="SYSTEM">System</option>
                  <option value="LIGHT">Light</option>
                  <option value="DARK">Dark</option>
                </select>
              </div>
            </div>
            <button type="submit" class="btn btn-primary" [disabled]="savingProfile()">
              {{ savingProfile() ? 'Saving...' : 'Save profile' }}
            </button>
          </form>
        </div>
      }

      @case ('security') {
        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Change Password</h2>
                <p class="card-subtitle">Revokes all other active sessions on update.</p>
              </div>
            </div>
            @if (passwordError()) {
              <div class="alert alert-error">{{ passwordError() }}</div>
            }
            <form [formGroup]="passwordForm" (ngSubmit)="updatePassword()" novalidate>
              <div class="field">
                <label for="pw-cur">Current password</label>
                <input
                  id="pw-cur"
                  type="password"
                  class="input"
                  formControlName="currentPassword"
                />
              </div>
              <div class="field">
                <label for="pw-new">New password</label>
                <input id="pw-new" type="password" class="input" formControlName="newPassword" />
                <span class="field-hint">Min 8 chars with uppercase, lowercase, and a number.</span>
              </div>
              <button type="submit" class="btn btn-primary" [disabled]="savingPassword()">
                {{ savingPassword() ? 'Updating...' : 'Update password' }}
              </button>
            </form>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Active Sessions</h2>
                <p class="card-subtitle">Rotating refresh sessions persisted in PostgreSQL.</p>
              </div>
              <button type="button" class="btn btn-danger btn-sm" (click)="logoutAllOpen.set(true)">
                Revoke all
              </button>
            </div>
            <div class="session-list">
              @for (s of sessions(); track s.id) {
                <div class="session-row">
                  <div>
                    <div style="display:flex;align-items:center;gap:6px;">
                      <strong>{{ s.deviceLabel || 'Unknown device' }}</strong>
                      @if (s.isCurrent) {
                        <pp-badge tone="success">Current</pp-badge>
                      }
                    </div>
                    <small class="muted">
                      {{ s.ipAddress || 'Unknown IP' }} · Last active
                      {{ s.lastUsedAt | date: 'short' }}
                    </small>
                  </div>
                  @if (!s.isCurrent) {
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      (click)="revokeSession(s.id)"
                    >
                      Revoke
                    </button>
                  }
                </div>
              } @empty {
                <p class="muted">No active sessions found.</p>
              }
            </div>
          </div>
        </div>
      }

      @case ('organization') {
        <div class="card" style="max-width:640px;">
          <div class="card-header">
            <div>
              <h2 class="card-title">Organization Settings</h2>
              <p class="card-subtitle mono">Slug: {{ orgDetail()?.slug }}</p>
            </div>
            @if (!auth.hasPermission('org:settings:update')) {
              <pp-badge tone="neutral">Read-only</pp-badge>
            }
          </div>
          @if (orgError()) {
            <div class="alert alert-error">{{ orgError() }}</div>
          }
          <form [formGroup]="orgForm" (ngSubmit)="saveOrg()" novalidate>
            <div class="field">
              <label for="org-name">Organization name</label>
              <input id="org-name" type="text" class="input" formControlName="name" />
            </div>
            <div class="field">
              <label for="org-desc">Description</label>
              <textarea
                id="org-desc"
                rows="2"
                class="textarea"
                formControlName="description"
              ></textarea>
            </div>
            <div class="grid-3">
              <div class="field">
                <label for="org-cur">Currency</label>
                <input
                  id="org-cur"
                  type="text"
                  class="input mono"
                  formControlName="defaultCurrency"
                />
              </div>
              <div class="field">
                <label for="org-tz">Timezone</label>
                <input id="org-tz" type="text" class="input" formControlName="defaultTimezone" />
              </div>
              <div class="field">
                <label for="org-hrs">Weekly hours</label>
                <input
                  id="org-hrs"
                  type="number"
                  class="input tabular"
                  formControlName="weeklyWorkHours"
                />
              </div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="org-ai">Default AI provider</label>
                <select id="org-ai" class="select" formControlName="aiProvider">
                  <option value="GEMINI">Google Gemini</option>
                  <option value="OPENAI">OpenAI</option>
                </select>
              </div>
              <div class="field">
                <label for="org-limit">Monthly AI token cap</label>
                <input
                  id="org-limit"
                  type="number"
                  class="input tabular"
                  formControlName="aiMonthlyTokenLimit"
                />
              </div>
            </div>
            @if (auth.hasPermission('org:settings:update')) {
              <button type="submit" class="btn btn-primary" [disabled]="savingOrg()">
                {{ savingOrg() ? 'Saving...' : 'Save organization settings' }}
              </button>
            }
          </form>
        </div>
      }

      @case ('members') {
        @if (auth.hasPermission('org:members:invite')) {
          <div class="card" style="margin-bottom:16px;">
            <div class="card-header">
              <div>
                <h2 class="card-title">Invite Member</h2>
                <p class="card-subtitle">
                  Invitations expire after 7 days and use single-use hashed tokens.
                </p>
              </div>
            </div>
            @if (inviteError()) {
              <div class="alert alert-error">{{ inviteError() }}</div>
            }
            <form [formGroup]="inviteForm" (ngSubmit)="sendInvite()" class="invite-row" novalidate>
              <input
                type="email"
                class="input"
                formControlName="email"
                placeholder="colleague@company.com"
                style="flex:2;"
              />
              <select class="select" formControlName="role" style="flex:1;min-width:160px;">
                @for (r of roles; track r) {
                  <option [value]="r">{{ roleLabel(r) }}</option>
                }
              </select>
              <button type="submit" class="btn btn-primary" [disabled]="inviting()">
                {{ inviting() ? 'Sending...' : 'Send invite' }}
              </button>
            </form>
          </div>
        }

        <div class="card" style="margin-bottom:16px;">
          <div class="card-header">
            <h2 class="card-title">Members ({{ members().length }})</h2>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Joined</th>
                  @if (auth.hasPermission('org:members:remove')) {
                    <th>Actions</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (m of members(); track m.id) {
                  <tr>
                    <td>
                      <strong>{{ m.fullName }}</strong>
                    </td>
                    <td class="muted">{{ m.email }}</td>
                    <td>
                      @if (auth.hasPermission('org:members:role:update')) {
                        <select
                          class="select"
                          style="width:auto;padding:4px 8px;font-size:12px;"
                          [value]="m.role"
                          (change)="changeMemberRole(m, $event)"
                        >
                          @for (r of roles; track r) {
                            <option [value]="r">{{ roleLabel(r) }}</option>
                          }
                        </select>
                      } @else {
                        <pp-badge tone="accent">{{ roleLabel(m.role) }}</pp-badge>
                      }
                    </td>
                    <td class="muted tabular">{{ m.joinedAt | date: 'mediumDate' }}</td>
                    @if (auth.hasPermission('org:members:remove')) {
                      <td>
                        <button
                          type="button"
                          class="btn btn-ghost btn-sm"
                          style="color:var(--status-danger);"
                          (click)="pendingRemoveMember.set(m)"
                        >
                          Remove
                        </button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        @if (auth.hasPermission('org:members:invite')) {
          <div class="card">
            <div class="card-header">
              <h2 class="card-title">Invitations</h2>
            </div>
            @if (invitations().length === 0) {
              <p class="muted" style="margin:0;">No invitations sent yet.</p>
            } @else {
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Expires</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (inv of invitations(); track inv.id) {
                      <tr>
                        <td>{{ inv.email }}</td>
                        <td>{{ roleLabel(inv.role) }}</td>
                        <td>
                          <pp-badge
                            [tone]="
                              inv.status === 'ACCEPTED'
                                ? 'success'
                                : inv.status === 'PENDING'
                                  ? 'warning'
                                  : 'neutral'
                            "
                          >
                            {{ inv.status }}
                          </pp-badge>
                        </td>
                        <td class="muted tabular">{{ inv.expiresAt | date: 'mediumDate' }}</td>
                        <td style="display:flex;gap:6px;">
                          @if (inv.status === 'PENDING' || inv.status === 'EXPIRED') {
                            <button
                              type="button"
                              class="btn btn-secondary btn-sm"
                              (click)="resendInvite(inv.id)"
                            >
                              Resend
                            </button>
                          }
                          @if (inv.status === 'PENDING') {
                            <button
                              type="button"
                              class="btn btn-ghost btn-sm"
                              style="color:var(--status-danger);"
                              (click)="revokeInvite(inv.id)"
                            >
                              Revoke
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        }
      }

      @case ('audit') {
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Organization Audit Logs</h2>
              <p class="card-subtitle">Append-only record of security and governance events.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Target</th>
                  <th>Correlation ID</th>
                </tr>
              </thead>
              <tbody>
                @for (log of auditLogs(); track log.id) {
                  <tr>
                    <td class="muted tabular">{{ log.createdAt | date: 'short' }}</td>
                    <td>
                      <span class="mono">{{ log.action }}</span>
                    </td>
                    <td>{{ log.actor?.email || 'System' }}</td>
                    <td class="muted">{{ log.targetType }}</td>
                    <td class="mono muted" style="font-size:11px;">
                      {{ log.correlationId || '—' }}
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="muted" style="text-align:center;padding:24px;">
                      No audit events recorded yet.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    }

    <pp-confirm-dialog
      [open]="logoutAllOpen()"
      title="Revoke all active sessions?"
      message="You will be signed out on this device and all other devices immediately."
      confirmLabel="Revoke all"
      (confirmed)="confirmLogoutAll()"
      (cancelled)="logoutAllOpen.set(false)"
    />

    <pp-confirm-dialog
      [open]="pendingRemoveMember() !== null"
      title="Remove member?"
      [message]="'Remove ' + (pendingRemoveMember()?.fullName ?? '') + ' from this organization?'"
      confirmLabel="Remove member"
      (confirmed)="confirmRemoveMember()"
      (cancelled)="pendingRemoveMember.set(null)"
    />
  `,
  styles: `
    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--border-subtle);
      margin-bottom: 20px;
      overflow-x: auto;
    }
    .tab {
      padding: 9px 14px;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
    }
    .tab:hover {
      color: var(--text-primary);
    }
    .tab.active {
      color: var(--accent-primary);
      border-bottom-color: var(--accent-primary);
    }
    .muted {
      color: var(--text-muted);
      font-size: 12px;
    }
    .session-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .session-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
    }
    .invite-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
})
export class SettingsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly orgs = inject(OrganizationService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly roles = ORG_ROLES;
  readonly tab = signal<SettingsTab>('profile');

  readonly savingProfile = signal(false);
  readonly savingPassword = signal(false);
  readonly savingOrg = signal(false);
  readonly inviting = signal(false);

  readonly passwordError = signal<string | null>(null);
  readonly orgError = signal<string | null>(null);
  readonly inviteError = signal<string | null>(null);

  readonly sessions = signal<SessionDto[]>([]);
  readonly orgDetail = signal<OrganizationDetailDto | null>(null);
  readonly members = signal<OrganizationMemberDto[]>([]);
  readonly invitations = signal<InvitationDto[]>([]);
  readonly auditLogs = signal<AuditLogDto[]>([]);

  readonly logoutAllOpen = signal(false);
  readonly pendingRemoveMember = signal<OrganizationMemberDto | null>(null);

  readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    jobTitle: [''],
    timezone: ['UTC', [Validators.required]],
    theme: ['SYSTEM' as ThemePreference],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: [
      '',
      [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/)],
    ],
  });

  readonly orgForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
    defaultCurrency: ['USD', [Validators.required]],
    defaultTimezone: ['UTC', [Validators.required]],
    weeklyWorkHours: [40, [Validators.required, Validators.min(1), Validators.max(168)]],
    aiProvider: ['GEMINI' as AIProviderPreference],
    aiMonthlyTokenLimit: [500000, [Validators.required, Validators.min(0)]],
  });

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    role: ['DEVELOPER' as OrgRole, [Validators.required]],
  });

  ngOnInit(): void {
    const user = this.auth.user();
    if (user) {
      this.profileForm.patchValue({
        fullName: user.fullName,
        jobTitle: user.jobTitle ?? '',
        timezone: user.timezone,
        theme: user.theme,
      });
    }

    const qTab = this.route.snapshot.queryParamMap.get('tab') as SettingsTab | null;
    if (qTab && ['profile', 'security', 'organization', 'members', 'audit'].includes(qTab)) {
      this.selectTab(qTab);
    }
  }

  selectTab(next: SettingsTab): void {
    this.tab.set(next);
    if (next === 'security') this.loadSessions();
    if (next === 'organization') this.loadOrg();
    if (next === 'members') this.loadMembersAndInvites();
    if (next === 'audit' && this.auth.hasPermission('org:audit:read')) this.loadAuditLogs();
  }

  roleLabel(role: OrgRole): string {
    return ROLE_LABELS[role];
  }

  saveProfile(): void {
    if (this.profileForm.invalid) return;
    this.savingProfile.set(true);
    this.auth.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: () => {
        this.toast.success('Profile updated.');
        this.savingProfile.set(false);
      },
      error: (err) => {
        this.toast.error(extractErrorMessage(err).message);
        this.savingProfile.set(false);
      },
    });
  }

  updatePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.savingPassword.set(true);
    this.passwordError.set(null);
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.toast.success('Password updated and other sessions revoked.');
        this.passwordForm.reset();
        this.savingPassword.set(false);
        this.loadSessions();
      },
      error: (err) => {
        this.passwordError.set(extractErrorMessage(err).message);
        this.savingPassword.set(false);
      },
    });
  }

  loadSessions(): void {
    this.auth.listSessions().subscribe((list) => this.sessions.set(list));
  }

  revokeSession(id: string): void {
    this.auth.revokeSession(id).subscribe({
      next: () => {
        this.toast.success('Session revoked.');
        this.loadSessions();
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  confirmLogoutAll(): void {
    this.logoutAllOpen.set(false);
    this.auth.logoutAll().subscribe(() => {
      void this.router.navigate(['/login']);
    });
  }

  loadOrg(): void {
    this.orgs.getCurrent().subscribe({
      next: (detail) => {
        this.orgDetail.set(detail);
        this.orgForm.patchValue({
          name: detail.name,
          description: detail.description ?? '',
          defaultCurrency: detail.defaultCurrency,
          defaultTimezone: detail.defaultTimezone,
          weeklyWorkHours: detail.weeklyWorkHours,
          aiProvider: detail.aiProvider,
          aiMonthlyTokenLimit: detail.aiMonthlyTokenLimit,
        });
        if (!this.auth.hasPermission('org:settings:update')) {
          this.orgForm.disable();
        } else {
          this.orgForm.enable();
        }
      },
    });
  }

  saveOrg(): void {
    if (this.orgForm.invalid) return;
    this.savingOrg.set(true);
    this.orgError.set(null);
    this.orgs.updateCurrent(this.orgForm.getRawValue()).subscribe({
      next: (detail) => {
        this.orgDetail.set(detail);
        this.auth.reloadProfile().subscribe();
        this.toast.success('Organization settings saved.');
        this.savingOrg.set(false);
      },
      error: (err) => {
        this.orgError.set(extractErrorMessage(err).message);
        this.savingOrg.set(false);
      },
    });
  }

  loadMembersAndInvites(): void {
    this.orgs.listMembers({ limit: 100 }).subscribe((res) => this.members.set(res.data));
    if (this.auth.hasPermission('org:members:invite')) {
      this.orgs.listInvitations().subscribe((list) => this.invitations.set(list));
    }
  }

  sendInvite(): void {
    if (this.inviteForm.invalid) return;
    this.inviting.set(true);
    this.inviteError.set(null);
    const { email, role } = this.inviteForm.getRawValue();
    this.orgs.inviteMember(email, role).subscribe({
      next: () => {
        this.toast.success(`Invitation sent to ${email}.`);
        this.inviteForm.reset({ email: '', role: 'DEVELOPER' });
        this.inviting.set(false);
        this.loadMembersAndInvites();
      },
      error: (err) => {
        this.inviteError.set(extractErrorMessage(err).message);
        this.inviting.set(false);
      },
    });
  }

  resendInvite(id: string): void {
    this.orgs.resendInvitation(id).subscribe({
      next: () => {
        this.toast.success('Invitation resent.');
        this.loadMembersAndInvites();
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  revokeInvite(id: string): void {
    this.orgs.revokeInvitation(id).subscribe({
      next: () => {
        this.toast.success('Invitation revoked.');
        this.loadMembersAndInvites();
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  changeMemberRole(member: OrganizationMemberDto, event: Event): void {
    const nextRole = (event.target as HTMLSelectElement).value as OrgRole;
    this.orgs.updateMember(member.id, { role: nextRole }).subscribe({
      next: () => {
        this.toast.success(`Updated role for ${member.fullName}.`);
        this.loadMembersAndInvites();
      },
      error: (err) => {
        this.toast.error(extractErrorMessage(err).message);
        this.loadMembersAndInvites();
      },
    });
  }

  confirmRemoveMember(): void {
    const member = this.pendingRemoveMember();
    this.pendingRemoveMember.set(null);
    if (!member) return;
    this.orgs.removeMember(member.id).subscribe({
      next: () => {
        this.toast.success(`Removed ${member.fullName}.`);
        this.loadMembersAndInvites();
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  loadAuditLogs(): void {
    this.orgs.listAuditLogs(1, 50).subscribe((res) => this.auditLogs.set(res.data));
  }
}
