import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { OrganizationService } from '../../core/services/organization.service';
import { ToastService } from '../../core/services/toast.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';

@Component({
  selector: 'pp-teams',
  standalone: true,
  imports: [ReactiveFormsModule, BadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Teams & Resource Workload</h1>
        <p class="page-subtitle">
          Organize cross-functional teams and monitor member capacity utilization.
        </p>
      </div>
    </div>

    @if (auth.hasPermission('team:create')) {
      <div class="card" style="margin-bottom:20px;">
        <h2 class="card-title" style="margin-bottom:12px;">Create Team</h2>
        <form [formGroup]="teamForm" (ngSubmit)="createTeam()" class="row-form">
          <input
            class="input"
            formControlName="name"
            placeholder="Team name (e.g. Mobile Squad)"
            style="flex:1;"
          />
          <input
            class="input"
            formControlName="description"
            placeholder="Short description"
            style="flex:2;"
          />
          <button type="submit" class="btn btn-primary" [disabled]="creating()">Create</button>
        </form>
      </div>
    }

    <div class="grid-2" style="margin-bottom:20px;">
      @for (t of teams(); track t.id) {
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">{{ t.name }}</h2>
              <p class="card-subtitle">{{ t.description || 'No description' }}</p>
            </div>
            <pp-badge tone="accent"
              >{{ t.members.length }} members · {{ t.projectCount }} projects</pp-badge
            >
          </div>
          <div class="chips">
            @for (m of t.members; track m.userId) {
              <span class="chip">{{ m.fullName }}</span>
            } @empty {
              <span class="muted">No members yet.</span>
            }
          </div>
          @if (auth.hasPermission('team:members:manage')) {
            <div style="display:flex;gap:8px;margin-top:12px;">
              <select #memberSel class="select" style="flex:1;padding:5px 8px;font-size:12px;">
                <option value="">Add org member...</option>
                @for (om of orgMembers(); track om.userId) {
                  <option [value]="om.userId">{{ om.fullName }} ({{ om.email }})</option>
                }
              </select>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                (click)="addMember(t.id, memberSel.value)"
              >
                Add
              </button>
            </div>
          }
        </div>
      }
    </div>

    @if (auth.hasPermission('workload:read')) {
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Team Workload & Capacity</h2>
            <p class="card-subtitle">Remaining estimated task hours vs. weekly member capacity.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Active Tasks</th>
                <th>Allocated / Capacity</th>
                <th>Utilization</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              @for (w of workload(); track w.userId) {
                <tr>
                  <td>
                    <strong>{{ w.fullName }}</strong>
                    <div class="muted">{{ w.jobTitle || w.email }}</div>
                  </td>
                  <td class="muted">{{ w.role }}</td>
                  <td class="tabular">{{ w.activeTaskCount }}</td>
                  <td class="tabular">{{ w.allocatedHours }}h / {{ w.weeklyCapacityHours }}h</td>
                  <td style="min-width:140px;">
                    <div class="bar-track">
                      <div
                        class="bar-fill"
                        [class.over]="w.overloaded"
                        [style.width.%]="w.utilizationPercent > 100 ? 100 : w.utilizationPercent"
                      ></div>
                    </div>
                    <small class="tabular muted">{{ w.utilizationPercent }}%</small>
                  </td>
                  <td>
                    <pp-badge
                      [tone]="
                        w.overloaded ? 'danger' : w.utilizationPercent >= 80 ? 'warning' : 'success'
                      "
                    >
                      {{
                        w.overloaded
                          ? 'Overloaded'
                          : w.utilizationPercent >= 80
                            ? 'High'
                            : 'Balanced'
                      }}
                    </pp-badge>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
  styles: `
    .row-form {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      font-size: 12px;
      padding: 3px 9px;
      background: var(--bg-elevated);
      border-radius: 999px;
    }
    .muted {
      font-size: 12px;
      color: var(--text-muted);
    }
    .bar-track {
      height: 6px;
      background: var(--bg-elevated);
      border-radius: 999px;
      overflow: hidden;
      margin-bottom: 2px;
    }
    .bar-fill {
      height: 100%;
      background: var(--accent-primary);
    }
    .bar-fill.over {
      background: var(--status-danger);
    }
  `,
})
export class TeamsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly ws = inject(WorkspaceService);
  private readonly orgs = inject(OrganizationService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly teams = signal<any[]>([]);
  readonly workload = signal<any[]>([]);
  readonly orgMembers = signal<any[]>([]);
  readonly creating = signal(false);

  readonly teamForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.ws.listTeams().subscribe((res) => this.teams.set(res));
    this.orgs.listMembers({ limit: 100 }).subscribe((res) => this.orgMembers.set(res.data));
    if (this.auth.hasPermission('workload:read')) {
      this.ws.getWorkload().subscribe((res) => this.workload.set(res));
    }
  }

  createTeam(): void {
    if (this.teamForm.invalid) return;
    this.creating.set(true);
    this.ws.createTeam(this.teamForm.getRawValue()).subscribe({
      next: () => {
        this.toast.success('Team created.');
        this.teamForm.reset();
        this.creating.set(false);
        this.load();
      },
      error: (err) => {
        this.toast.error(extractErrorMessage(err).message);
        this.creating.set(false);
      },
    });
  }

  addMember(teamId: string, userId: string): void {
    if (!userId) return;
    this.ws.addTeamMember(teamId, userId).subscribe({
      next: () => {
        this.toast.success('Added member to team.');
        this.load();
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }
}
