import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BadgeComponent } from '../../shared/components/badge.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';

@Component({
  selector: 'pp-planned-feature',
  standalone: true,
  imports: [RouterLink, BadgeComponent, EmptyStateComponent],
  template: `
    <div class="page-header">
      <div>
        <div style="display:flex;align-items:center;gap:10px;">
          <h1 class="page-title">{{ title() }}</h1>
          <pp-badge tone="warning">Planned · {{ phase() }}</pp-badge>
        </div>
        <p class="page-subtitle">
          This module is scheduled in the ProjectPilot AI roadmap and intentionally has no mock data.
        </p>
      </div>
    </div>

    <pp-empty-state
      icon="clock"
      [title]="title() + ' is not implemented yet'"
      [description]="description()"
    >
      <a routerLink="/overview" class="btn btn-secondary">Back to Overview</a>
      <a routerLink="/settings" class="btn btn-primary">Open Workspace Settings</a>
    </pp-empty-state>
  `,
})
export class PlannedFeatureComponent {
  readonly title = input<string>('Feature');
  readonly phase = input<string>('Upcoming Phase');
  readonly description = input<string>('Scheduled for an upcoming implementation phase.');
}
