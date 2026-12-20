import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'pp-overview',
  standalone: true,
  imports: [RouterLink, DatePipe, BadgeComponent, IconComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">{{ auth.activeOrg()?.name ?? 'Overview' }}</h1>
        <p class="page-subtitle">
          Live portfolio health, delivery progress, milestones, and activity computed from
          PostgreSQL.
        </p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a routerLink="/projects" class="btn btn-primary">
          <pp-icon name="projects" [size]="15" />
          Open Projects
        </a>
        <a routerLink="/ai-assistant" class="btn btn-secondary">
          <pp-icon name="ai" [size]="15" />
          AI Assistant
        </a>
      </div>
    </div>

    @if (error()) {
      <div class="alert alert-error">{{ error() }}</div>
    }

    @if (loading()) {
      <div class="grid-4" style="margin-bottom:20px;">
        @for (_ of [1, 2, 3, 4]; track $index) {
          <div class="card skeleton-card"></div>
        }
      </div>
    } @else if (data(); as d) {
      <div class="grid-4" style="margin-bottom:20px;">
        <div class="card stat-card">
          <span class="stat-label">Active Projects</span>
          <strong class="stat-value tabular"
            >{{ d.activeProjectCount }} / {{ d.projectCount }}</strong
          >
          <span class="stat-meta"
            >{{ d.memberCount }} members · {{ d.pendingInvitationCount }} pending invites</span
          >
        </div>
        <div class="card stat-card">
          <span class="stat-label">Task Completion</span>
          <strong class="stat-value tabular">{{ d.completionRatePercent }}%</strong>
          <span class="stat-meta tabular"
            >{{ d.completedTaskCount }} of {{ d.taskCount }} tasks done</span
          >
        </div>
        <div class="card stat-card">
          <span class="stat-label">Overdue Tasks</span>
          <strong
            class="stat-value tabular"
            [style.color]="
              d.overdueTaskCount > 0 ? 'var(--status-danger)' : 'var(--status-success)'
            "
          >
            {{ d.overdueTaskCount }}
          </strong>
          <span class="stat-meta">Past due date & incomplete</span>
        </div>
        <div class="card stat-card">
          <span class="stat-label">Blocked Tasks</span>
          <strong
            class="stat-value tabular"
            [style.color]="d.blockedTaskCount > 0 ? 'var(--status-warning)' : 'var(--text-primary)'"
          >
            {{ d.blockedTaskCount }}
          </strong>
          <span class="stat-meta">Needs dependency resolution</span>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Project Health Distribution</h2>
            <a routerLink="/projects" style="font-size:12px;">View all →</a>
          </div>
          <div class="bar-list">
            <div class="bar-item">
              <span>On Track</span>
              <div class="bar-track">
                <div
                  class="bar-fill success"
                  [style.width.%]="pct(d.healthBreakdown.ON_TRACK, d.projectCount)"
                ></div>
              </div>
              <strong class="tabular">{{ d.healthBreakdown.ON_TRACK }}</strong>
            </div>
            <div class="bar-item">
              <span>At Risk</span>
              <div class="bar-track">
                <div
                  class="bar-fill warning"
                  [style.width.%]="pct(d.healthBreakdown.AT_RISK, d.projectCount)"
                ></div>
              </div>
              <strong class="tabular">{{ d.healthBreakdown.AT_RISK }}</strong>
            </div>
            <div class="bar-item">
              <span>Critical</span>
              <div class="bar-track">
                <div
                  class="bar-fill danger"
                  [style.width.%]="pct(d.healthBreakdown.CRITICAL, d.projectCount)"
                ></div>
              </div>
              <strong class="tabular">{{ d.healthBreakdown.CRITICAL }}</strong>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Task Status Breakdown</h2>
            <a routerLink="/my-tasks" style="font-size:12px;">My Tasks →</a>
          </div>
          <div class="status-grid">
            @for (key of statusKeys; track key) {
              <div class="status-pill">
                <span class="status-name">{{ key.replace('_', ' ') }}</span>
                <strong class="tabular">{{ d.statusBreakdown[key] ?? 0 }}</strong>
              </div>
            }
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Upcoming Milestones (14 days)</h2>
            <a routerLink="/roadmap" style="font-size:12px;">Roadmap →</a>
          </div>
          @if (d.upcomingMilestones.length === 0) {
            <p class="muted" style="margin:0;">No upcoming milestones in the next 14 days.</p>
          } @else {
            <div class="list-stack">
              @for (m of d.upcomingMilestones; track m.id) {
                <div class="list-row">
                  <div>
                    <strong>{{ m.title }}</strong>
                    <div class="muted">{{ m.projectKey }} · {{ m.projectName }}</div>
                  </div>
                  <div style="text-align:right;">
                    <pp-badge [tone]="m.overdue ? 'danger' : 'accent'">{{
                      m.overdue ? 'Overdue' : m.status
                    }}</pp-badge>
                    <div class="muted tabular">{{ m.dueDate }}</div>
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recent Activity</h2>
            <a routerLink="/reports" style="font-size:12px;">Reports →</a>
          </div>
          @if (d.recentActivity.length === 0) {
            <p class="muted" style="margin:0;">No project activity recorded yet.</p>
          } @else {
            <div class="list-stack">
              @for (a of d.recentActivity; track a.id) {
                <div class="list-row">
                  <div>
                    <span class="mono" style="font-size:12px;">{{ a.action }}</span>
                    <div class="muted">
                      {{ a.actorName }}
                      @if (a.projectKey) {
                        · {{ a.projectKey }}
                      }
                    </div>
                  </div>
                  <span class="muted tabular">{{ a.createdAt | date: 'short' }}</span>
                </div>
              }
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: `
    .skeleton-card {
      height: 104px;
      background: var(--bg-elevated);
    }
    .stat-card {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .stat-label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-muted);
    }
    .stat-value {
      font-size: 26px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }
    .stat-meta {
      font-size: 12px;
      color: var(--text-muted);
    }
    .muted {
      font-size: 12px;
      color: var(--text-muted);
    }
    .bar-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .bar-item {
      display: grid;
      grid-template-columns: 76px 1fr 28px;
      align-items: center;
      gap: 10px;
      font-size: 13px;
    }
    .bar-track {
      height: 8px;
      background: var(--bg-elevated);
      border-radius: 999px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 240ms ease;
    }
    .bar-fill.success {
      background: var(--status-success);
    }
    .bar-fill.warning {
      background: var(--status-warning);
    }
    .bar-fill.danger {
      background: var(--status-danger);
    }
    .status-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .status-pill {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 10px;
      background: var(--bg-elevated);
      border-radius: var(--radius-sm);
      font-size: 12px;
    }
    .status-name {
      color: var(--text-secondary);
    }
    .list-stack {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .list-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 9px 10px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      font-size: 13px;
    }
  `,
})
export class OverviewComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly ws = inject(WorkspaceService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly data = signal<any | null>(null);
  readonly statusKeys = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'];

  ngOnInit(): void {
    this.ws.getOverview().subscribe({
      next: (res) => {
        this.data.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(extractErrorMessage(err).message);
        this.loading.set(false);
      },
    });
  }

  pct(count: number, total: number): number {
    return total > 0 ? Math.round((count / total) * 100) : 0;
  }
}
