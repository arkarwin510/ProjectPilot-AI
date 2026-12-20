import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { ThemeService } from './theme.service';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ThemeService],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('stores access token in memory only and resolves active org permissions', () => {
    service.login({ email: 'maya@acme.local', password: 'Password1!' }).subscribe();

    const req = httpMock.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBeTrue();

    req.flush({
      accessToken: 'jwt-token-in-memory',
      user: {
        id: 'u1',
        email: 'maya@acme.local',
        fullName: 'Maya Lin',
        avatarUrl: null,
        jobTitle: 'VP Eng',
        timezone: 'UTC',
        theme: 'DARK',
        isSuperAdmin: false,
        createdAt: new Date().toISOString(),
        organizations: [
          {
            organizationId: 'org-1',
            name: 'Acme Studio',
            slug: 'acme-studio',
            logoUrl: null,
            role: 'ORG_ADMIN',
            status: 'ACTIVE',
            permissions: ['org:members:invite', 'org:settings:update'],
          },
        ],
      },
    });

    expect(service.isAuthenticated()).toBeTrue();
    expect(service.accessToken()).toBe('jwt-token-in-memory');
    expect(service.hasPermission('org:members:invite')).toBeTrue();
    expect(service.hasPermission('platform:orgs:read')).toBeFalse();
    expect(localStorage.getItem('pp_active_org_id')).toBe('org-1');
  });

  it('clears auth state on logout even when backend fails', () => {
    service.logout().subscribe();
    const req = httpMock.expectOne('/api/v1/auth/logout');
    req.flush({ message: 'err' }, { status: 500, statusText: 'Server Error' });
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.accessToken()).toBeNull();
  });
});
