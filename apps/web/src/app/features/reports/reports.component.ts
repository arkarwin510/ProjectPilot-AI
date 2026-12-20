import { Component, inject, OnInit, signal } from '@angular/core';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';

@Component({
  selector: 'pp-reports',
  standalone: true,
  imports: [BadgeComponent, EmptyStateComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Reports & Analytics</h1>
        <p class="page-subtitle">
          Every KPI, distribution, and export is computed directly from PostgreSQL.
        </p>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select
          class="select"
          style="width:240px;"
          [value]="selectedProjectId()"
          (change)="selectProject($event)"
        >
          @for (p of projects(); track p.id) {
            <option [value]="p.id">{{ p.key }} — {{ p.name }}</option>
          }
        </select>
        @if (report()) {
          <button type="button" class="btn btn-secondary" (click)="download('csv')">
            Export CSV
          </button>
          <button type="button" class="btn btn-primary" (click)="download('markdown')">
            Export Markdown
          </button>
        }
      </div>
    </div>

    @if (error()) {
      <div class="alert alert-error">{{ error() }}</div>
    }

    @if (projects().length === 0) {
      <pp-empty-state
        icon="reports"
        title="No projects available"
        description="Create a project first to generate live analytics and exports."
      />
    } @else if (report(); as r) {
      <div class="grid-4" style="margin-bottom:16px;">
        <div class="card stat">
          <span class="lbl">Completion Rate</span>
          <strong class="val tabular">{{ r.kpis.completionRatePercent }}%</strong>
          <small class="muted">{{ r.kpis.completedTasks }} / {{ r.kpis.totalTasks }} tasks</small>
        </div>
        <div class="card stat">
          <span class="lbl">Health</span>
          <div style="margin:6px 0;">
            <pp-badge
              [tone]="
                r.health === 'CRITICAL' ? 'danger' : r.health === 'AT_RISK' ? 'warning' : 'success'
              "
            >
              {{ r.health.replace('_', ' ') }}
            </pp-badge>
          </div>
          <small class="muted"
            >{{ r.kpis.overdueTasks }} overdue · {{ r.kpis.blockedTasks }} blocked</small
          >
        </div>
        <div class="card stat">
          <span class="lbl">Effort Logged</span>
          <strong class="val tabular">{{ r.kpis.actualHours }}h</strong>
          <small class="muted">vs {{ r.kpis.estimatedHours }}h estimated</small>
        </div>
        <div class="card stat">
          <span class="lbl">Milestones</span>
          <strong class="val tabular"
            >{{ r.kpis.milestonesCompleted }} / {{ r.kpis.milestonesTotal }}</strong
          >
          <small class="muted">Completed</small>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <h2 class="card-title" style="margin-bottom:12px;">Overdue Tasks</h2>
          @if (r.overdueTaskList.length === 0) {
            <p class="muted" style="margin:0;">Zero overdue tasks.</p>
          } @else {
            <div class="stack">
              @for (t of r.overdueTaskList; track t.taskKey) {
                <div class="row">
                  <span
                    ><strong class="mono">{{ t.taskKey }}</strong> {{ t.title }}</span
                  >
                  <pp-badge tone="danger">Due {{ t.dueDate }}</pp-badge>
                </div>
              }
            </div>
          }
        </div>

        <div class="card">
          <h2 class="card-title" style="margin-bottom:12px;">Sprint Performance</h2>
          @if (r.sprintPerformance.length === 0) {
            <p class="muted" style="margin:0;">No sprints recorded for this project.</p>
          } @else {
            <div class="stack">
              @for (s of r.sprintPerformance; track s.name) {
                <div class="row">
                  <span
                    ><strong>{{ s.name }}</strong> ·
                    <small class="muted">{{ s.status }}</small></span
                  >
                  <span class="tabular">{{ s.completedPoints }} / {{ s.committedPoints }} pts</span>
                </div>
              }
            </div>
          }
        </div>
      </div>

      @if (r.budget; as b) {
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Budget Utilization</h2>
              <p class="card-subtitle">
                Estimated vs. actual recorded labor + non-labor expenses ({{ b.currency }}).
              </p>
            </div>
            <pp-badge
              [tone]="
                b.alertLevel === 'CRITICAL'
                  ? 'danger'
                  : b.alertLevel === 'WARNING'
                    ? 'warning'
                    : 'success'
              "
            >
              {{ b.utilizationPercent }}% utilized
            </pp-badge>
          </div>
          <div class="grid-4">
            <div>
              <span class="lbl">Total Budget</span>
              <div class="val-sm tabular">{{ b.currency }} {{ b.totalBudget }}</div>
            </div>
            <div>
              <span class="lbl">Estimated Cost</span>
              <div class="val-sm tabular">{{ b.currency }} {{ b.totalEstimatedCost }}</div>
            </div>
            <div>
              <span class="lbl">Actual Cost</span>
              <div class="val-sm tabular">{{ b.currency }} {{ b.totalActualCost }}</div>
            </div>
            <div>
              <span class="lbl">Remaining</span>
              <div class="val-sm tabular">{{ b.currency }} {{ b.remainingBudget }}</div>
            </div>
          </div>
        </div>
      }
    }
  `,
  styles: `
    .stat {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .lbl {
      font-size: 12px;
      color: var(--text-muted);
    }
    .val {
      font-size: 26px;
      font-weight: 600;
    }
    .val-sm {
      font-size: 18px;
      font-weight: 600;
      margin-top: 2px;
    }
    .muted {
      font-size: 12px;
      color: var(--text-muted);
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      background: var(--bg-elevated);
      border-radius: var(--radius-sm);
      font-size: 13px;
    }
  `,
})
export class ReportsComponent implements OnInit {
  private readonly ws = inject(WorkspaceService);

  readonly projects = signal<any[]>([]);
  readonly selectedProjectId = signal('');
  readonly report = signal<any | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.ws.listProjects({ limit: 100 }).subscribe((res) => {
      this.projects.set(res.data);
      if (res.data[0]) {
        this.selectedProjectId.set(res.data[0].id);
        this.loadReport(res.data[0].id);
      }
    });
  }

  selectProject(e: Event): void {
    const id = (e.target as HTMLSelectElement).value;
    this.selectedProjectId.set(id);
    this.loadReport(id);
  }

  loadReport(projectId: string): void {
    this.error.set(null);
    this.ws.getProjectReport(projectId).subscribe({
      next: (res) => this.report.set(res),
      error: (err) => this.error.set(extractErrorMessage(err).message),
    });
  }

  download(format: 'csv' | 'markdown'): void {
    const id = this.selectedProjectId();
    if (!id) return;
    this.ws.exportProjectReport(id, format).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = format === 'csv' ? 'project-report.csv' : 'project-report.md';
      a.click();
      URL.revokeObjectURL(url);
    });
  }
}
