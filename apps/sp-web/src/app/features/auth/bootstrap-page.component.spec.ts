import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/api/auth.service';
import { BootstrapPageComponent } from './bootstrap-page.component';

describe('BootstrapPageComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('explains the setup handoff and navigates directly to setup after admin creation', async () => {
    const authService = {
      bootstrap: vi.fn().mockReturnValue(
        of({
          bootstrapRequired: false,
          authenticated: true,
          username: 'admin',
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [BootstrapPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(BootstrapPageComponent);
    const component = fixture.componentInstance as any;

    fixture.detectChanges();

    component.form.setValue({
      username: 'admin',
      password: 'long-password-123',
      confirmPassword: 'long-password-123',
    });
    component.submit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(authService.bootstrap).toHaveBeenCalledWith({
      username: 'admin',
      password: 'long-password-123',
    });
    expect(fixture.nativeElement.textContent).toContain(
      'After this, Stasharr opens required integration setup',
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Admin account created. Opening required integration setup next.',
    );
    expect(navigate).toHaveBeenCalledWith(['/setup'], {
      queryParams: {
        from: 'bootstrap',
      },
    });
  });

  it('explains why an invalid form was not submitted', async () => {
    const authService = { bootstrap: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [BootstrapPageComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    }).compileComponents();

    const fixture = TestBed.createComponent(BootstrapPageComponent);
    const component = fixture.componentInstance as any;
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();

    component.form.setValue({
      username: 'ab',
      password: 'short',
      confirmPassword: 'short',
    });
    expect(element.textContent).not.toContain('Password must be');

    element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(authService.bootstrap).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Username must be 3 to 64 characters.');
    expect(element.textContent).toContain('Password must be 12 to 128 characters.');
  });
});
