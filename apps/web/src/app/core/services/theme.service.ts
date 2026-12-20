import { Injectable, signal } from '@angular/core';
import { ThemePreference } from '../models/contracts';

const STORAGE_KEY = 'pp_theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly preference = signal<ThemePreference>('SYSTEM');
  readonly resolved = signal<'light' | 'dark'>('light');

  private mediaQuery: MediaQueryList | null = null;

  init(): void {
    const saved = localStorage.getItem(STORAGE_KEY) as ThemePreference | null;
    if (saved === 'LIGHT' || saved === 'DARK' || saved === 'SYSTEM') {
      this.preference.set(saved);
    }

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      this.mediaQuery.addEventListener('change', () => {
        if (this.preference() === 'SYSTEM') this.apply();
      });
    }
    this.apply();
  }

  setPreference(pref: ThemePreference): void {
    this.preference.set(pref);
    localStorage.setItem(STORAGE_KEY, pref);
    this.apply();
  }

  toggle(): void {
    const next: ThemePreference = this.resolved() === 'dark' ? 'LIGHT' : 'DARK';
    this.setPreference(next);
  }

  private apply(): void {
    const pref = this.preference();
    const isDark =
      pref === 'DARK' || (pref === 'SYSTEM' && (this.mediaQuery?.matches ?? false));
    const theme: 'light' | 'dark' = isDark ? 'dark' : 'light';
    this.resolved.set(theme);
    document.documentElement.setAttribute('data-theme', theme);
  }
}
