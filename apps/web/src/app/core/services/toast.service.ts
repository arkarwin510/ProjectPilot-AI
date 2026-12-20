import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
  correlationId?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private counter = 0;
  readonly toasts = signal<ToastMessage[]>([]);

  show(kind: ToastMessage['kind'], message: string, correlationId?: string): void {
    const id = ++this.counter;
    this.toasts.update((list) => [...list, { id, kind, message, correlationId }]);
    setTimeout(() => this.dismiss(id), kind === 'error' ? 6000 : 3800);
  }

  success(message: string): void {
    this.show('success', message);
  }

  error(message: string, correlationId?: string): void {
    this.show('error', message, correlationId);
  }

  info(message: string): void {
    this.show('info', message);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
