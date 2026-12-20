import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('validates email and password before submitting', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.form.invalid).toBeTrue();
    component.submit();
    expect(component.form.controls.email.touched).toBeTrue();
    expect(component.submitting()).toBeFalse();

    component.form.setValue({ email: 'invalid-email', password: 'pw' });
    expect(component.form.controls.email.invalid).toBeTrue();

    component.form.setValue({ email: 'maya@acme.local', password: 'Password1!' });
    expect(component.form.valid).toBeTrue();
  });
});
