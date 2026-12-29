import { flushPromises } from '@vue/test-utils';
import { reply, stubApi } from '../../testing/api';
import { SIGNED_IN, SIGNED_OUT, signedInRoutes } from '../../testing/fixtures';
import { mountApp } from '../../testing/mount-app';

const LOGIN = 'POST /api/auth/login';

describe('login page', () => {
  async function open(loginResponse: unknown) {
    const api = stubApi({
      ...signedInRoutes(),
      'GET /api/auth/status': SIGNED_OUT,
      [LOGIN]: loginResponse,
    });
    const { wrapper, router } = await mountApp('/login');
    const button = wrapper.get<HTMLButtonElement>('button[type="submit"]');
    const signIn = async (username: string, password: string) => {
      await wrapper.get('input[autocomplete="username"]').setValue(username);
      await wrapper.get('input[autocomplete="current-password"]').setValue(password);
      await wrapper.get('form').trigger('submit');
      await flushPromises();
    };
    const messages = () => wrapper.findAll('.p-message').map((message) => message.text());
    return { api, wrapper, router, button, signIn, messages };
  }

  it('signs in and opens the app', async () => {
    const { api, router, signIn } = await open(() => {
      api.routes['GET /api/auth/status'] = SIGNED_IN;
      return SIGNED_IN;
    });
    await signIn('admin', 'a-password');
    expect(api.callsTo(LOGIN).map((call) => call.body)).toEqual([
      { username: 'admin', password: 'a-password' },
    ]);
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/home'));
  });

  it('blocks a second submit while signing in', async () => {
    let respond!: (value: unknown) => void;
    const { api, button, signIn } = await open(() => new Promise((resolve) => (respond = resolve)));
    await signIn('admin', 'a-password');
    await signIn('admin', 'a-password');
    expect(api.callsTo(LOGIN)).toHaveLength(1);
    expect(button.element.disabled).toBe(true);
    expect(button.text()).toBe('Signing in...');

    respond(reply(401));
    await flushPromises();
    expect(button.element.disabled).toBe(false);
    expect(button.text()).toBe('Sign in');
  });

  it.each([
    ['', 'a-password', 'Username must be 3 to 64 characters.'],
    [' ab ', 'a-password', 'Username must be 3 to 64 characters.'],
    ['a'.repeat(65), 'a-password', 'Username must be 3 to 64 characters.'],
    ['admin', '', 'Enter your password.'],
    ['admin', 'a'.repeat(129), 'Password must be at most 128 characters.'],
  ])('explains an invalid form (%j, %j)', async (username, password, message) => {
    const { api, signIn, messages } = await open(SIGNED_IN);
    expect(messages()).toEqual([]);
    await signIn(username, password);
    expect(messages()).toEqual([message]);
    expect(api.callsTo(LOGIN)).toHaveLength(0);
  });

  it.each([
    [401, undefined, 'Invalid username or password.'],
    [409, undefined, 'No admin account exists yet. Complete first-run bootstrap instead.'],
    [429, undefined, 'Too many login attempts. Wait a minute and try again.'],
    [429, { message: 'Wait 30 seconds.' }, 'Wait 30 seconds.'],
    [400, { message: ['username is too short', 'other'] }, 'username is too short'],
    [500, undefined, 'Failed to sign in.'],
  ])('explains a %i response with body %j', async (status, body, message) => {
    const { router, signIn, messages } = await open(reply(status, body));
    await signIn('admin', 'a-password');
    expect(messages()).toEqual([message]);
    expect(router.currentRoute.value.path).toBe('/login');
  });

  it('links to first-run bootstrap', async () => {
    const { wrapper } = await open(SIGNED_IN);
    expect(wrapper.get('.support-copy a').attributes('href')).toBe('/bootstrap');
  });
});
