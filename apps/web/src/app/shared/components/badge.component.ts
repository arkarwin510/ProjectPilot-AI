import { Component, input } from '@angular/core';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'pp-badge',
  standalone: true,
  template: `<span class="badge" [attr.data-tone]="tone()"><ng-content /></span>`,
  styles: `
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.5;
      white-space: nowrap;
      background: var(--status-neutral-bg);
      color: var(--text-secondary);
    }
    .badge[data-tone='accent'] {
      background: var(--accent-soft);
      color: var(--accent-soft-text);
    }
    .badge[data-tone='success'] {
      background: var(--status-success-bg);
      color: var(--status-success);
    }
    .badge[data-tone='warning'] {
      background: var(--status-warning-bg);
      color: var(--status-warning);
    }
    .badge[data-tone='danger'] {
      background: var(--status-danger-bg);
      color: var(--status-danger);
    }
  `,
})
export class BadgeComponent {
  readonly tone = input<BadgeTone>('neutral');
}
