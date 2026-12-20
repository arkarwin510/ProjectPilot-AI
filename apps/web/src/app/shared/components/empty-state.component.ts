import { Component, input } from '@angular/core';
import { IconComponent, IconName } from './icon.component';

@Component({
  selector: 'pp-empty-state',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="empty">
      <div class="empty-icon"><pp-icon [name]="icon()" [size]="22" /></div>
      <h3>{{ title() }}</h3>
      <p>{{ description() }}</p>
      <div class="empty-actions"><ng-content /></div>
    </div>
  `,
  styles: `
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 40px 24px;
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
    }
    .empty-icon {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: var(--bg-elevated);
      color: var(--text-secondary);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 12px;
    }
    h3 {
      margin: 0 0 6px;
      font-size: 15px;
      font-weight: 600;
    }
    p {
      margin: 0 0 16px;
      max-width: 420px;
      font-size: 13px;
      color: var(--text-muted);
    }
    .empty-actions {
      display: flex;
      gap: 8px;
    }
  `,
})
export class EmptyStateComponent {
  readonly icon = input<IconName>('projects');
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}
