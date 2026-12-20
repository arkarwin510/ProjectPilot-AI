import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { refreshInterceptor } from './refresh.interceptor';

describe('refreshInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let router: Router;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', children: [] }]),
        provideHttpClient(withInterceptors([refreshInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => httpMock.verify());

  it('refreshes once on 401 and replays the original request with the new access token', () => {
    let result: unknown = null;
    http.get('/api/v1/organizations/current').subscribe((res) => (result = res));

    const first = httpMock.expectOne('/api/v1/organizations/current');
    first.flush({ message: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

    const refresh = httpMock.expectOne('/api/v1/auth/refresh');
    refresh.flush({
      accessToken: 'fresh-jwt',
      user: {
        id: 'u1',
        email: 'maya@acme.local',
        fullName: 'Maya',
        avatarUrl: null,
        jobTitle: null,
        timezone: 'UTC',
        theme: 'LIGHT',
        isSuperAdmin: false,
        createdAt: new Date().toISOString(),
        organizations: [],
      },
    });

    const retried = httpMock.expectOne('/api/v1/organizations/current');
    expect(retried.request.headers.get('Authorization')).toBe('Bearer fresh-jwt');
    retried.flush({ id: 'org-1', name: 'Acme' });

    expect(result).toEqual({ id: 'org-1', name: 'Acme' });
  });

  it('clears state and redirects to login when refresh fails', () => {
    const navSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    const clearSpy = spyOn(auth, 'clearAuthState').and.callThrough();

    http.get('/api/v1/organizations/current').subscribe({
      error: () => undefined,
    });

    httpMock
      .expectOne('/api/v1/organizations/current')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock
      .expectOne('/api/v1/auth/refresh')
      .flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(clearSpy).toHaveBeenCalled();
    expect(navSpy).toHaveBeenCalledWith(['/login']);
  });
});
