import { Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'pp-toast-container',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="toast-stack" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <div class="toast" [attr.data-kind]="toast.kind" role="status">
          <div class="toast-body">
            <span>{{ toast.message }}</span>
            @if (toast.correlationId) {
              <small class="mono">Ref: {{ toast.correlationId }}</small>
            }
          </div>
          <button
            type="button"
            class="close-btn"
            aria-label="Dismiss notification"
            (click)="toastService.dismiss(toast.id)"
          >
            <pp-icon name="x" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toast-stack {
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 1200;
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-width: 360px;
    }
    .toast {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 14px;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-left: 3px solid var(--accent-primary);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-md);
      font-size: 13px;
    }
    .toast[data-kind='success'] {
      border-left-color: var(--status-success);
    }
    .toast[data-kind='error'] {
      border-left-color: var(--status-danger);
    }
    .toast-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .toast-body small {
      font-size: 11px;
      color: var(--text-muted);
    }
    .close-btn {
      background: none;
      border: none;
      cursor: pointer;
      color: var(--text-muted);
      padding: 2px;
    }
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
