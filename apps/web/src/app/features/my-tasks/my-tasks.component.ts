import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TaskStatus } from '../../core/models/contracts';
import { ToastService } from '../../core/services/toast.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';

@Component({
  selector: 'pp-my-tasks',
  standalone: true,
  imports: [RouterLink, BadgeComponent, EmptyStateComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">My Tasks</h1>
        <p class="page-subtitle">All tasks assigned to you across authorized projects.</p>
      </div>
      <div style="display:flex;gap:8px;">
        <button
          type="button"
          class="btn"
          [class.btn-primary]="!onlyOverdue()"
          [class.btn-secondary]="onlyOverdue()"
          (click)="setOverdue(false)"
        >
          All Assigned
        </button>
        <button
          type="button"
          class="btn"
          [class.btn-danger]="onlyOverdue()"
          [class.btn-secondary]="!onlyOverdue()"
          (click)="setOverdue(true)"
        >
          Overdue Only
        </button>
      </div>
    </div>

    @if (tasks().length === 0 && !loading()) {
      <pp-empty-state
        icon="tasks"
        title="No assigned tasks"
        description="Tasks assigned to you across projects will appear here."
      >
        <a routerLink="/projects" class="btn btn-primary">Browse Projects</a>
      </pp-empty-state>
    } @else {
      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Task</th>
                <th>Project</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due</th>
                <th>Est. / Actual</th>
              </tr>
            </thead>
            <tbody>
              @for (t of tasks(); track t.id) {
                <tr>
                  <td>
                    <span class="mono" style="font-size:12px;">{{ t.taskKey }}</span>
                  </td>
                  <td>
                    <a [routerLink]="['/projects', t.projectId]" style="font-weight:500;">{{
                      t.title
                    }}</a>
                  </td>
                  <td class="muted">{{ t.projectName }}</td>
                  <td>
                    <pp-badge
                      [tone]="
                        t.priority === 'CRITICAL'
                          ? 'danger'
                          : t.priority === 'HIGH'
                            ? 'warning'
                            : 'neutral'
                      "
                    >
                      {{ t.priority }}
                    </pp-badge>
                  </td>
                  <td>
                    <select
                      class="select"
                      style="width:auto;padding:4px 8px;font-size:12px;"
                      [value]="t.status"
                      (change)="changeStatus(t, $event)"
                    >
                      @for (s of statuses; track s) {
                        <option [value]="s">{{ s.replace('_', ' ') }}</option>
                      }
                    </select>
                  </td>
                  <td class="tabular muted">{{ t.dueDate || '—' }}</td>
                  <td class="tabular muted">{{ t.estimatedHours }}h / {{ t.actualHours }}h</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
  styles: `
    .muted {
      font-size: 12px;
      color: var(--text-muted);
    }
  `,
})
export class MyTasksComponent implements OnInit {
  private readonly ws = inject(WorkspaceService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly onlyOverdue = signal(false);
  readonly tasks = signal<any[]>([]);
  readonly statuses: TaskStatus[] = [
    'BACKLOG',
    'TODO',
    'IN_PROGRESS',
    'IN_REVIEW',
    'DONE',
    'BLOCKED',
    'CANCELLED',
  ];

  ngOnInit(): void {
    this.load();
  }

  setOverdue(val: boolean): void {
    this.onlyOverdue.set(val);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.ws.listMyTasks({ overdue: this.onlyOverdue() }).subscribe({
      next: (res) => {
        this.tasks.set(res.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  changeStatus(task: any, e: Event): void {
    const status = (e.target as HTMLSelectElement).value as TaskStatus;
    this.ws.updateTask(task.id, { status }).subscribe({
      next: () => {
        this.toast.success(`${task.taskKey} moved to ${status.replace('_', ' ')}.`);
        this.load();
      },
    });
  }
}
