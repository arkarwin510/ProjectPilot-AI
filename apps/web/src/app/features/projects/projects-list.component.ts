import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { Priority } from '../../core/models/contracts';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'pp-projects-list',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, BadgeComponent, EmptyStateComponent, IconComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Projects</h1>
        <p class="page-subtitle">
          Manage scope, milestones, sprints, budgets, and delivery health.
        </p>
      </div>
      @if (auth.hasPermission('project:create')) {
        <button type="button" class="btn btn-primary" (click)="showCreate.set(!showCreate())">
          <pp-icon name="plus" [size]="15" />
          New Project
        </button>
      }
    </div>

    @if (showCreate()) {
      <div class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <h2 class="card-title">Create Project</h2>
          <button type="button" class="btn btn-ghost btn-sm" (click)="showCreate.set(false)">
            Close
          </button>
        </div>
        @if (createError()) {
          <div class="alert alert-error">{{ createError() }}</div>
        }
        <form [formGroup]="form" (ngSubmit)="createProject()" novalidate>
          <div class="grid-3">
            <div class="field">
              <label for="pkey">Key (uppercase)</label>
              <input id="pkey" class="input mono" formControlName="key" placeholder="CRM" />
            </div>
            <div class="field">
              <label for="pname">Project name</label>
              <input
                id="pname"
                class="input"
                formControlName="name"
                placeholder="Enterprise CRM Rollout"
              />
            </div>
            <div class="field">
              <label for="pprio">Priority</label>
              <select id="pprio" class="select" formControlName="priority">
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="pdesc">Description</label>
            <textarea
              id="pdesc"
              rows="2"
              class="textarea"
              formControlName="description"
              placeholder="Project scope and goals"
            ></textarea>
          </div>
          <div class="grid-3">
            <div class="field">
              <label for="pstart">Start date</label>
              <input id="pstart" type="date" class="input" formControlName="startDate" />
            </div>
            <div class="field">
              <label for="pend">Target end date</label>
              <input id="pend" type="date" class="input" formControlName="endDate" />
            </div>
            <div class="field">
              <label for="pbudget">Initial budget (USD)</label>
              <input
                id="pbudget"
                type="number"
                class="input tabular"
                formControlName="initialBudget"
              />
            </div>
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="saving()">
            {{ saving() ? 'Creating...' : 'Create Project' }}
          </button>
        </form>
      </div>
    }

    <div class="filters">
      <input
        type="search"
        class="input"
        style="max-width:300px;"
        placeholder="Search by name or key..."
        (input)="onSearch($event)"
      />
      <select class="select" style="width:180px;" (change)="onStatus($event)">
        <option value="">All statuses</option>
        <option value="PLANNING">Planning</option>
        <option value="ACTIVE">Active</option>
        <option value="ON_HOLD">On Hold</option>
        <option value="COMPLETED">Completed</option>
        <option value="ARCHIVED">Archived</option>
      </select>
    </div>

    @if (projects().length === 0 && !loading()) {
      <pp-empty-state
        icon="projects"
        title="No projects found"
        description="Create your first project or use the AI Project Planner to draft epics, stories, and tasks."
      >
        <a routerLink="/ai-assistant" class="btn btn-secondary">Draft with AI</a>
      </pp-empty-state>
    } @else {
      <div class="grid-3">
        @for (p of projects(); track p.id) {
          <a [routerLink]="['/projects', p.id]" class="card proj-card">
            <div class="proj-top">
              <span class="mono key-chip">{{ p.key }}</span>
              <pp-badge
                [tone]="
                  p.health === 'CRITICAL'
                    ? 'danger'
                    : p.health === 'AT_RISK'
                      ? 'warning'
                      : 'success'
                "
              >
                {{ p.health.replace('_', ' ') }}
              </pp-badge>
            </div>
            <h3 class="proj-name">{{ p.name }}</h3>
            <p class="proj-desc">{{ p.description || 'No description provided.' }}</p>
            <div class="progress-wrap">
              <div class="progress-meta">
                <span>{{ p.status }} · {{ p.priority }}</span>
                <strong class="tabular">{{ p.progressPercent }}%</strong>
              </div>
              <div class="bar-track">
                <div class="bar-fill" [style.width.%]="p.progressPercent"></div>
              </div>
            </div>
            <div class="proj-foot tabular">
              <span>{{ p.completedTaskCount }}/{{ p.taskCount }} tasks</span>
              <span>{{ p.memberCount }} members</span>
              @if (p.overdueTaskCount > 0) {
                <span style="color:var(--status-danger);">{{ p.overdueTaskCount }} overdue</span>
              }
            </div>
          </a>
        }
      </div>
    }
  `,
  styles: `
    .filters {
      display: flex;
      gap: 10px;
      margin-bottom: 18px;
      flex-wrap: wrap;
    }
    .proj-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      color: inherit;
      text-decoration: none;
      transition: border-color 120ms ease;
    }
    .proj-card:hover {
      border-color: var(--accent-primary);
      text-decoration: none;
    }
    .proj-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .key-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 5px;
      background: var(--bg-elevated);
      color: var(--text-secondary);
    }
    .proj-name {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
    }
    .proj-desc {
      margin: 0;
      font-size: 12px;
      color: var(--text-muted);
      min-height: 34px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .progress-meta {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--text-muted);
      margin-bottom: 4px;
    }
    .bar-track {
      height: 6px;
      background: var(--bg-elevated);
      border-radius: 999px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      background: var(--accent-primary);
      border-radius: 999px;
    }
    .proj-foot {
      display: flex;
      gap: 12px;
      font-size: 12px;
      color: var(--text-secondary);
      border-top: 1px solid var(--border-subtle);
      padding-top: 10px;
    }
  `,
})
export class ProjectsListComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly ws = inject(WorkspaceService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showCreate = signal(false);
  readonly createError = signal<string | null>(null);
  readonly projects = signal<any[]>([]);

  private search = '';
  private status = '';

  readonly form = this.fb.nonNullable.group({
    key: ['', [Validators.required, Validators.pattern(/^[A-Z][A-Z0-9]{1,11}$/)]],
    name: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
    priority: ['MEDIUM' as Priority],
    startDate: [''],
    endDate: [''],
    initialBudget: [0],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.ws
      .listProjects({ search: this.search || undefined, status: this.status || undefined })
      .subscribe({
        next: (res) => {
          this.projects.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  onSearch(e: Event): void {
    this.search = (e.target as HTMLInputElement).value.trim();
    this.load();
  }

  onStatus(e: Event): void {
    this.status = (e.target as HTMLSelectElement).value;
    this.load();
  }

  createProject(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.createError.set('Enter a valid uppercase key (e.g. CRM) and project name.');
      return;
    }
    this.saving.set(true);
    this.createError.set(null);
    const raw = this.form.getRawValue();
    this.ws
      .createProject({
        key: raw.key,
        name: raw.name,
        description: raw.description || undefined,
        priority: raw.priority,
        startDate: raw.startDate || undefined,
        endDate: raw.endDate || undefined,
        initialBudget: raw.initialBudget > 0 ? raw.initialBudget : undefined,
      })
      .subscribe({
        next: () => {
          this.toast.success(`Project ${raw.key} created.`);
          this.form.reset({
            key: '',
            name: '',
            description: '',
            priority: 'MEDIUM',
            startDate: '',
            endDate: '',
            initialBudget: 0,
          });
          this.showCreate.set(false);
          this.saving.set(false);
          this.load();
        },
        error: (err) => {
          this.createError.set(extractErrorMessage(err).message);
          this.saving.set(false);
        },
      });
  }
}
