import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';

@Component({
  selector: 'pp-roadmap',
  standalone: true,
  imports: [RouterLink, BadgeComponent, EmptyStateComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">Portfolio Roadmap</h1>
        <p class="page-subtitle">
          Cross-project epics, target dates, and milestones from PostgreSQL.
        </p>
      </div>
    </div>

    @if (items().length === 0 && !loading()) {
      <pp-empty-state
        icon="roadmap"
        title="No roadmap entries yet"
        description="Create projects, epics, and milestones to populate the portfolio roadmap."
      >
        <a routerLink="/projects" class="btn btn-primary">Go to Projects</a>
      </pp-empty-state>
    } @else {
      <div style="display:flex;flex-direction:column;gap:16px;">
        @for (p of items(); track p.id) {
          <div class="card">
            <div class="card-header">
              <div>
                <a [routerLink]="['/projects', p.id]" class="card-title"
                  >{{ p.key }} — {{ p.name }}</a
                >
                <p class="card-subtitle tabular">
                  {{ p.startDate || 'TBD' }} → {{ p.endDate || 'TBD' }}
                </p>
              </div>
              <pp-badge tone="accent">{{ p.status }}</pp-badge>
            </div>

            <div class="grid-2">
              <div>
                <h4 class="sub-h">Epics ({{ p.epics.length }})</h4>
                @for (ep of p.epics; track ep.id) {
                  <div class="road-row">
                    <span class="dot" [style.background]="ep.color"></span>
                    <span style="flex:1;">{{ ep.title }}</span>
                    <small class="muted tabular"
                      >{{ ep.startDate || '—' }} → {{ ep.targetDate || '—' }}</small
                    >
                  </div>
                } @empty {
                  <p class="muted">No epics defined.</p>
                }
              </div>
              <div>
                <h4 class="sub-h">Milestones ({{ p.milestones.length }})</h4>
                @for (m of p.milestones; track m.id) {
                  <div class="road-row">
                    <span class="diamond"></span>
                    <span style="flex:1;">{{ m.title }}</span>
                    <pp-badge [tone]="m.status === 'COMPLETED' ? 'success' : 'neutral'">{{
                      m.dueDate
                    }}</pp-badge>
                  </div>
                } @empty {
                  <p class="muted">No milestones scheduled.</p>
                }
              </div>
            </div>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .sub-h {
      margin: 0 0 8px;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
    }
    .road-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
      background: var(--bg-elevated);
      border-radius: var(--radius-sm);
      margin-bottom: 6px;
      font-size: 13px;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .diamond {
      width: 8px;
      height: 8px;
      background: var(--accent-primary);
      transform: rotate(45deg);
      flex-shrink: 0;
    }
    .muted {
      font-size: 12px;
      color: var(--text-muted);
      margin: 0;
    }
  `,
})
export class RoadmapComponent implements OnInit {
  private readonly ws = inject(WorkspaceService);
  readonly loading = signal(true);
  readonly items = signal<any[]>([]);

  ngOnInit(): void {
    this.ws.getRoadmap().subscribe({
      next: (res) => {
        this.items.set(res);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
