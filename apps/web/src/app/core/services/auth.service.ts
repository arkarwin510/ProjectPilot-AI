import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, Observable, of, tap } from 'rxjs';
import {
  AuthResponseDto,
  Permission,
  SessionDto,
  ThemePreference,
  UserOrganizationMembershipDto,
  UserProfileDto,
} from '../models/contracts';
import { ThemeService } from './theme.service';

const ACTIVE_ORG_STORAGE_KEY = 'pp_active_org_id';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly themeService = inject(ThemeService);

  private readonly accessTokenSignal = signal<string | null>(null);
  private readonly userSignal = signal<UserProfileDto | null>(null);
  private readonly activeOrgIdSignal = signal<string | null>(
    localStorage.getItem(ACTIVE_ORG_STORAGE_KEY),
  );
  private readonly initializedSignal = signal<boolean>(false);
  private initPromise: Promise<boolean> | null = null;

  readonly accessToken = this.accessTokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly initialized = this.initializedSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.userSignal() !== null && this.accessTokenSignal() !== null);

  readonly organizations = computed<UserOrganizationMembershipDto[]>(
    () => this.userSignal()?.organizations ?? [],
  );

  readonly activeOrg = computed<UserOrganizationMembershipDto | null>(() => {
    const orgs = this.organizations();
    if (orgs.length === 0) return null;
    const preferredId = this.activeOrgIdSignal();
    return orgs.find((o) => o.organizationId === preferredId) ?? orgs[0] ?? null;
  });

  readonly activeOrgId = computed<string | null>(() => this.activeOrg()?.organizationId ?? null);

  readonly activePermissions = computed<readonly Permission[]>(
    () => this.activeOrg()?.permissions ?? [],
  );

  hasPermission(permission: Permission): boolean {
    return this.activePermissions().includes(permission);
  }

  ensureInitialized(): Promise<boolean> {
    if (this.initializedSignal()) {
      return Promise.resolve(this.isAuthenticated());
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = firstValueFrom(
      this.refreshSession().pipe(
        catchError(() => {
          this.clearAuthState();
          return of(null);
        }),
      ),
    ).then((res) => {
      this.initializedSignal.set(true);
      this.initPromise = null;
      return res !== null;
    });

    return this.initPromise;
  }

  register(payload: {
    email: string;
    password: string;
    fullName: string;
    jobTitle?: string;
  }): Observable<AuthResponseDto> {
    return this.http
      .post<AuthResponseDto>('/api/v1/auth/register', payload, { withCredentials: true })
      .pipe(tap((res) => this.applyAuthResponse(res)));
  }

  login(payload: { email: string; password: string }): Observable<AuthResponseDto> {
    return this.http
      .post<AuthResponseDto>('/api/v1/auth/login', payload, { withCredentials: true })
      .pipe(tap((res) => this.applyAuthResponse(res)));
  }

  refreshSession(): Observable<AuthResponseDto> {
    return this.http
      .post<AuthResponseDto>('/api/v1/auth/refresh', {}, { withCredentials: true })
      .pipe(tap((res) => this.applyAuthResponse(res)));
  }

  logout(): Observable<void> {
    return this.http
      .post<void>('/api/v1/auth/logout', {}, { withCredentials: true })
      .pipe(
        catchError(() => of(undefined)),
        tap(() => this.clearAuthState()),
      );
  }

  logoutAll(): Observable<void> {
    return this.http
      .post<void>('/api/v1/auth/logout-all', {}, { withCredentials: true })
      .pipe(tap(() => this.clearAuthState()));
  }

  requestPasswordReset(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/v1/auth/password-reset/request', { email });
  }

  resetPassword(token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/v1/auth/password-reset/confirm', {
      token,
      newPassword,
    });
  }

  reloadProfile(): Observable<UserProfileDto> {
    return this.http.get<UserProfileDto>('/api/v1/users/me').pipe(
      tap((user) => {
        this.userSignal.set(user);
        this.syncActiveOrg(user.organizations);
      }),
    );
  }

  updateProfile(payload: {
    fullName?: string;
    jobTitle?: string;
    timezone?: string;
    theme?: ThemePreference;
  }): Observable<UserProfileDto> {
    return this.http.patch<UserProfileDto>('/api/v1/users/me', payload).pipe(
      tap((user) => {
        this.userSignal.set(user);
        if (payload.theme) this.themeService.setPreference(payload.theme);
      }),
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.patch<void>('/api/v1/users/me/password', { currentPassword, newPassword });
  }

  listSessions(): Observable<SessionDto[]> {
    return this.http.get<SessionDto[]>('/api/v1/auth/sessions');
  }

  revokeSession(sessionId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/auth/sessions/${sessionId}`);
  }

  setActiveOrg(organizationId: string): void {
    this.activeOrgIdSignal.set(organizationId);
    localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, organizationId);
  }

  clearAuthState(): void {
    this.accessTokenSignal.set(null);
    this.userSignal.set(null);
    this.initializedSignal.set(true);
  }

  private applyAuthResponse(res: AuthResponseDto): void {
    this.accessTokenSignal.set(res.accessToken);
    this.userSignal.set(res.user);
    this.syncActiveOrg(res.user.organizations);
    this.themeService.setPreference(res.user.theme);
    this.initializedSignal.set(true);
  }

  private syncActiveOrg(orgs: UserOrganizationMembershipDto[]): void {
    if (orgs.length === 0) {
      this.activeOrgIdSignal.set(null);
      localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
      return;
    }
    const current = this.activeOrgIdSignal();
    if (!current || !orgs.some((o) => o.organizationId === current)) {
      this.setActiveOrg(orgs[0]!.organizationId);
    }
  }
}
