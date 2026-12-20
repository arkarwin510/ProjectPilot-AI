import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';

@Component({
  selector: 'pp-sprints-overview',
  standalone: true,
  imports: [RouterLink, BadgeComponent, EmptyStateComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Agile & Sprints</h1>
        <p class="page-subtitle">Active and planned sprints across your authorized projects.</p>
      </div>
    </div>

    @if (sprints().length === 0 && !loading()) {
      <pp-empty-state
        icon="sprints"
        title="No active or planned sprints"
        description="Open a project workspace to plan and start sprints from your backlog."
      >
        <a routerLink="/projects" class="btn btn-primary">Open Projects</a>
      </pp-empty-state>
    } @else {
      <div class="grid-2">
        @for (s of sprints(); track s.id) {
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">{{ s.name }}</h2>
                <p class="card-subtitle">{{ s.project?.key }} — {{ s.project?.name }}</p>
              </div>
              <pp-badge [tone]="s.status === 'ACTIVE' ? 'success' : 'accent'">{{
                s.status
              }}</pp-badge>
            </div>
            <p class="goal">{{ s.goal || 'No sprint goal set.' }}</p>
            <div class="meta-row tabular">
              <span
                >Committed: <strong>{{ s.committedPoints }} pts</strong></span
              >
              <span
                >Completed: <strong>{{ s.completedPoints }} pts</strong></span
              >
              <span>{{ s.startDate || 'TBD' }} → {{ s.endDate || 'TBD' }}</span>
            </div>
            <a
              [routerLink]="['/projects', s.projectId]"
              [queryParams]="{ tab: 'agile' }"
              class="btn btn-secondary btn-sm"
              style="margin-top:12px;"
            >
              Open Sprint Board →
            </a>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .goal {
      margin: 0 0 12px;
      font-size: 13px;
      color: var(--text-secondary);
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 12px;
      color: var(--text-muted);
    }
  `,
})
export class SprintsOverviewComponent implements OnInit {
  private readonly ws = inject(WorkspaceService);
  readonly loading = signal(true);
  readonly sprints = signal<any[]>([]);

  ngOnInit(): void {
    this.ws.listActiveSprints().subscribe({
      next: (res) => {
        this.sprints.set(res);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
