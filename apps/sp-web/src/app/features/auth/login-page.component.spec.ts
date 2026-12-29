import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../core/api/auth.service';
import { LoginPageComponent } from './login-page.component';

describe('LoginPageComponent', () => {
  const login = vi.fn();

  beforeEach(() => {
    login.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { login } }],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function render() {
    const navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginPageComponent);
    const root = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();

    const button = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const signIn = async (username: string, password: string) => {
      for (const [autocomplete, value] of [
        ['username', username],
        ['current-password', password],
      ]) {
        const input = root.querySelector<HTMLInputElement>(
          `input[autocomplete="${autocomplete}"]`,
        )!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      button.click();
      await settle();
    };

    return { root, button, signIn, settle, navigateByUrl };
  }

  it('signs in and opens the app', async () => {
    login.mockReturnValue(of({ bootstrapRequired: false, authenticated: true, username: 'admin' }));
    const { signIn, navigateByUrl } = await render();

    await signIn('admin', 'a-password');

    expect(login).toHaveBeenCalledExactlyOnceWith({ username: 'admin', password: 'a-password' });
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('blocks a second submit while signing in', async () => {
    const response = new Subject<never>();
    login.mockReturnValue(response);
    const { button, signIn, settle } = await render();

    await signIn('admin', 'a-password');
    expect(button.disabled).toBe(true);
    expect(button.textContent?.trim()).toBe('Signing in...');

    response.error(new HttpErrorResponse({ status: 401 }));
    await settle();
    expect(button.disabled).toBe(false);
    expect(button.textContent?.trim()).toBe('Sign in');
  });

  it.each([
    ['', 'a-password'],
    ['ab', 'a-password'],
    ['a'.repeat(65), 'a-password'],
    ['admin', ''],
  ])('does not send an invalid form (%j, %j)', async (username, password) => {
    const { signIn } = await render();
    await signIn(username, password);
    expect(login).not.toHaveBeenCalled();
  });

  it.each([
    [401, null, 'Invalid username or password.'],
    [409, null, 'No admin account exists yet. Complete first-run bootstrap instead.'],
    [429, null, 'Too many login attempts. Wait a minute and try again.'],
    [429, { message: 'Wait 30 seconds.' }, 'Wait 30 seconds.'],
    [400, { message: ['username is too short', 'other'] }, 'username is too short'],
    [500, null, 'Failed to sign in.'],
  ])('explains a %i response with body %j', async (status, error, message) => {
    login.mockReturnValue(throwError(() => new HttpErrorResponse({ status, error })));
    const { root, signIn, navigateByUrl } = await render();

    await signIn('admin', 'a-password');

    expect(root.querySelector('.p-message')?.textContent?.trim()).toBe(message);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('links to first-run bootstrap', async () => {
    const { root } = await render();
    expect(root.querySelector('.support-copy a')?.getAttribute('href')).toBe('/bootstrap');
  });
});
