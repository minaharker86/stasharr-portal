import { flushPromises } from '@vue/test-utils';
import { useRuntimeHealthStore } from '../core/api/runtime-health.store';
import { reply, stubApi } from '../testing/api';
import {
  SIGNED_OUT,
  buildRuntimeHealth,
  buildSetupStatus,
  signedInRoutes,
} from '../testing/fixtures';
import { stubMatchMedia } from '../testing/match-media';
import { mountApp } from '../testing/mount-app';

const PHONE = '(max-width: 720px)';
const HEALTH = 'POST /api/health/runtime/refresh';
const SETUP = 'GET /api/setup/status';
const byTestId = (id: string) => `[data-testid="${id}"]`;

describe('app shell', () => {
  async function open(routes: Record<string, unknown> = {}, path = '/scenes') {
    const api = stubApi({ ...signedInRoutes(), ...routes });
    return { api, ...(await mountApp(path)) };
  }

  it('shows the sidebar on wide screens', async () => {
    const { wrapper } = await open();
    expect(wrapper.findAll('a.nav-item').map((link) => link.text())).toEqual([
      'Home',
      'Scenes',
      'Acquisition',
      'Library',
      'Performers',
      'Studios',
      'Settings',
    ]);
    expect(wrapper.get('.session-user').text()).toBe('admin');
    expect(wrapper.find(byTestId('mobile-bottom-nav')).exists()).toBe(false);
    expect(wrapper.find(byTestId('degraded-banner')).exists()).toBe(false);
    expect(wrapper.find(byTestId('settings-nav-indicator')).exists()).toBe(false);
  });

  it.each([
    ['/home', 'Home'],
    ['/scenes?sort=TITLE', 'Scenes'],
    ['/scene/abc', 'Scenes'],
    ['/performer/abc', 'Performers'],
    ['/studio/abc', 'Studios'],
    ['/settings/about', 'Settings'],
  ])('marks the current section for %s', async (path, label) => {
    const { wrapper } = await open({}, path);
    expect(wrapper.findAll('a.nav-item.active').map((link) => link.text())).toEqual([label]);
  });

  it('keeps names for screen readers when the sidebar is collapsed', async () => {
    const { wrapper } = await open();
    await wrapper.get('.collapse-btn').trigger('click');
    expect(wrapper.get('.collapse-btn').attributes('aria-label')).toBe('Expand navigation');
    expect(wrapper.get('a.nav-item').text()).toBe('');
    expect(wrapper.get('a.nav-item').attributes('aria-label')).toBe('Home');
  });

  it('shows bottom navigation on phones, with the rest under More', async () => {
    const setMatching = stubMatchMedia(PHONE);
    const { wrapper, router } = await open();
    expect(wrapper.find(byTestId('desktop-sidebar')).exists()).toBe(false);
    expect(wrapper.findAll('.mobile-nav-item').map((item) => item.text())).toEqual([
      'Home',
      'Scenes',
      'Acquisition',
      'Library',
      'More',
    ]);

    const more = wrapper.get(byTestId('mobile-more-trigger'));
    await more.trigger('click');
    expect(more.attributes('aria-expanded')).toBe('true');
    expect(wrapper.findAll('.mobile-more-item').map((item) => item.text())).toEqual([
      'Performers',
      'Studios',
      'Settings',
    ]);

    await router.push('/studios');
    await flushPromises();
    expect(wrapper.find(byTestId('mobile-more-sheet')).exists()).toBe(false);
    expect(more.classes()).toContain('active');

    setMatching();
    await flushPromises();
    expect(wrapper.find(byTestId('desktop-sidebar')).exists()).toBe(true);
  });

  it('shows an outage and how to repair it, until the service recovers', async () => {
    const { api, wrapper } = await open({ [HEALTH]: buildRuntimeHealth('WHISPARR') });
    const banner = wrapper.get(byTestId('degraded-banner'));
    expect(banner.text()).toContain('Runtime outage');
    expect(banner.text()).toContain('Whisparr is currently unavailable.');
    expect(banner.get('a').attributes('href')).toBe('/settings/integrations');
    expect(wrapper.get(byTestId('settings-nav-indicator')).text()).toBe('Repair');

    api.routes[HEALTH] = buildRuntimeHealth();
    await useRuntimeHealthStore().refresh();
    await flushPromises();
    expect(wrapper.find(byTestId('degraded-banner')).exists()).toBe(false);
  });

  it('shows an outage on phones', async () => {
    stubMatchMedia(PHONE);
    const { wrapper } = await open({ [HEALTH]: buildRuntimeHealth('STASH') });
    expect(wrapper.find(byTestId('degraded-banner')).exists()).toBe(true);
    expect(wrapper.find(byTestId('mobile-more-indicator')).exists()).toBe(true);
    await wrapper.get(byTestId('mobile-more-trigger')).trigger('click');
    expect(wrapper.get(byTestId('mobile-settings-nav-indicator')).text()).toBe('Repair');
  });

  it('puts an incomplete setup before an outage', async () => {
    const { wrapper } = await open(
      { [SETUP]: buildSetupStatus({ whisparr: false }), [HEALTH]: buildRuntimeHealth('STASH') },
      '/settings',
    );
    const text = wrapper.get(byTestId('degraded-banner')).text();
    expect(text).toContain('Repair needed');
    expect(text).toContain('Whisparr needs repair.');
    expect(text).not.toContain('Stash is currently unavailable.');
  });

  it('checks the setup again after navigation and ignores a failed check', async () => {
    const { api, wrapper, router } = await open();
    api.routes[SETUP] = buildSetupStatus({ stash: false });
    await router.push('/library');
    await flushPromises();
    expect(wrapper.get(byTestId('degraded-banner')).text()).toContain('Stash needs repair.');

    api.routes[SETUP] = reply(500);
    await router.push('/scenes');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/scenes');
    expect(wrapper.get(byTestId('degraded-banner')).text()).toContain('Stash needs repair.');
  });

  it.each([
    ['desktop', '.logout-btn'],
    ['phone', '.mobile-logout-btn'],
  ])('signs out once and opens the login page (%s)', async (layout, selector) => {
    if (layout === 'phone') {
      stubMatchMedia(PHONE);
    }
    const { api, wrapper, router } = await open({
      'POST /api/auth/logout': () => {
        api.routes['GET /api/auth/status'] = SIGNED_OUT;
        return SIGNED_OUT;
      },
    });
    if (layout === 'phone') {
      await wrapper.get(byTestId('mobile-more-trigger')).trigger('click');
    }
    const button = wrapper.get(selector);
    void button.trigger('click');
    void button.trigger('click');
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'));
    await flushPromises();
    expect(api.callsTo('POST /api/auth/logout')).toHaveLength(1);
    expect(document.querySelector('.p-toast')?.textContent).toContain('Signed out');
  });
});
