import { reply } from '../../testing/api';
import { NO_ADMIN, SIGNED_IN, buildSetupStatus } from '../../testing/fixtures';
import { openPage, settle } from '../../testing/open-page';

const BOOTSTRAP = 'POST /api/auth/bootstrap';
const PASSWORD = 'a-long-password';

describe('bootstrap page', () => {
  async function open(response: unknown) {
    const page = await openPage('/bootstrap', {
      'GET /api/auth/status': NO_ADMIN,
      'GET /api/setup/status': { ...buildSetupStatus({ catalog: false }), catalogProvider: null },
      'GET /api/integrations': [],
      [BOOTSTRAP]: response,
    });
    const { wrapper } = page;
    const create = async (username: string, password: string, confirmation: string) => {
      const [name, first, second] = wrapper.findAll('form input');
      await name.setValue(username);
      await first.setValue(password);
      await second.setValue(confirmation);
      await wrapper.get('form').trigger('submit');
      await settle();
    };
    const messages = () => wrapper.findAll('.p-message').map((message) => message.text());
    return { ...page, create, messages };
  }

  it('creates the account and continues with setup', async () => {
    const { api, wrapper, url, create } = await open(() => {
      api.routes['GET /api/auth/status'] = SIGNED_IN;
      return SIGNED_IN;
    });
    await create('admin', PASSWORD, PASSWORD);
    expect(api.callsTo(BOOTSTRAP).map(({ body }) => body)).toEqual([
      { username: 'admin', password: PASSWORD },
    ]);
    expect(url()).toBe('/setup?from=bootstrap');
    expect(wrapper.get('[data-testid="setup-bootstrap-handoff"]').text()).toContain(
      'Connect the required integrations next',
    );
  });

  it.each([
    ['ab', PASSWORD, PASSWORD, 'Username must be 3 to 64 characters.'],
    ['admin', 'short', 'short', 'Password must be 12 to 128 characters.'],
    ['admin', PASSWORD, '', 'Confirm your password.'],
    ['admin', PASSWORD, 'something-else', 'New password and confirmation must match.'],
  ])('explains an invalid form (%j, %j, %j)', async (username, password, confirmation, message) => {
    const { api, create, messages } = await open(SIGNED_IN);
    expect(messages()).toEqual([]);
    await create(username, password, confirmation);
    expect(messages()).toEqual([message]);
    expect(api.callsTo(BOOTSTRAP)).toHaveLength(0);
  });

  it.each([
    [409, 'Bootstrap is already complete. Sign in with the existing admin account.'],
    [500, 'Failed to create the admin account.'],
  ])('explains a %i response', async (status, message) => {
    const { url, create, messages } = await open(reply(status));
    await create('admin', PASSWORD, PASSWORD);
    expect(messages()).toEqual([message]);
    expect(url()).toBe('/bootstrap');
  });
});
