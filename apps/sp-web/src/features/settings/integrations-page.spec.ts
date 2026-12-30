import Select from 'primevue/select';
import type { SetupStatusResponse } from '../../core/api/setup.types';
import { reply } from '../../testing/api';
import {
  HEALTH,
  buildEmptyIntegration,
  buildIntegration,
  buildSetupStatus,
} from '../../testing/fixtures';
import { byTestId, field, openPage, settle, toasts } from '../../testing/open-page';

const LIST = 'GET /api/integrations';
const RUNTIME = 'POST /api/health/runtime/refresh';
const DEFAULTS = 'GET /api/auto-requests/defaults';
const SAVE_DEFAULTS = 'PUT /api/auto-requests/defaults';
const OPTIONS = {
  defaults: null,
  rootFolders: [{ id: 1, path: '/data', accessible: true }],
  qualityProfiles: [{ id: 4, name: 'HD' }],
};
const ALL = [buildIntegration('STASH'), buildIntegration('WHISPARR'), buildIntegration('STASHDB')];

describe('integration settings', () => {
  async function open(routes: Record<string, unknown> = {}) {
    const page = await openPage('/settings/integrations', {
      [LIST]: ALL,
      'GET /api/v1/status': HEALTH,
      [DEFAULTS]: OPTIONS,
      ...routes,
    });
    const { wrapper } = page;
    const button = (label: string, inside = '.integrations-page') => {
      const found = wrapper
        .get(inside)
        .findAll<HTMLButtonElement>('button')
        .find((candidate) => candidate.text() === label);
      expect(found, label).toBeDefined();
      return found!;
    };
    const press = async (label: string, inside?: string) => {
      await button(label, inside).trigger('click');
      await settle();
    };
    const accept = async () => {
      const accepts = document.querySelectorAll<HTMLElement>('.p-confirmdialog-accept-button');
      expect(accepts).toHaveLength(1);
      accepts[0].click();
      await settle();
    };
    return { ...page, button, press, accept };
  }

  /** The guard lets degraded instances in, as long as setup was completed. */
  const degraded = (required: Partial<SetupStatusResponse['required']>) => ({
    ...buildSetupStatus(required),
    setupComplete: true,
  });

  it('shows that everything is ready', async () => {
    const { wrapper } = await open();
    const text = wrapper.get('.readiness-overview').text();
    expect(text).toContain('3 of 3 required services ready');
    expect(text).toContain('Every required service has passed readiness checks.');
    expect(text).not.toContain('Repair needed');
    expect(wrapper.get('.global-health').text()).toContain('1.2.3');
  });

  it('says what to repair', async () => {
    const { wrapper } = await open({
      'GET /api/setup/status': degraded({ catalog: false }),
      [LIST]: [...ALL.slice(0, 2), buildIntegration('STASHDB', { status: 'ERROR' })],
    });
    expect(wrapper.get('.readiness-overview').text()).toContain(
      'Repair needed: StashDB needs repair. Use Save & Test on the affected integration below.',
    );
    expect(wrapper.get(byTestId('integration-STASHDB')).text()).toContain(
      'or reset catalog setup to switch providers.',
    );
  });

  it('points to setup when no provider is chosen', async () => {
    const { wrapper } = await open({
      'GET /api/setup/status': { ...degraded({ catalog: false }), catalogProvider: null },
    });
    expect(wrapper.findAll('.integration-panel')).toHaveLength(2);
    expect(wrapper.get('.readiness-overview').text()).toContain('Return to setup');
  });

  it('tells when the settings were saved but the test failed', async () => {
    const failed = buildIntegration('STASH', { status: 'ERROR', lastErrorMessage: 'no route' });
    const { api, wrapper } = await open({
      'POST /api/integrations/STASH/test': failed,
    });
    const checks = api.callsTo(RUNTIME).length;
    api.routes[LIST] = [failed, ...ALL.slice(1)];
    await wrapper.get(`${byTestId('integration-STASH')} form`).trigger('submit');
    await settle();
    const text = wrapper.get(byTestId('integration-STASH')).text();
    expect(text).toContain('Stash settings were saved, but the test failed.');
    expect(text).toContain('no route');
    expect(api.callsTo(RUNTIME)).toHaveLength(checks + 1);
    // A blank field keeps the stored key.
    expect(api.callsTo('POST /api/integrations/STASH/test')[0].body).toEqual({
      enabled: true,
      baseUrl: 'http://service.local',
    });
  });

  it('keeps working settings and the typed ones when a test fails', async () => {
    const { api, wrapper } = await open({
      'POST /api/integrations/STASH/test': buildIntegration('STASH', {
        status: 'ERROR',
        lastErrorMessage: 'no route',
      }),
    });
    const panel = wrapper.get(byTestId('integration-STASH'));
    const baseUrl = panel.findAll<HTMLInputElement>('.p-inputtext')[1];
    await baseUrl.setValue('http://typo.local');
    await panel.get('form').trigger('submit');
    await settle();
    expect(panel.text()).toContain(
      'The test failed, so Stash keeps its previous settings. no route',
    );
    expect(baseUrl.element.value).toBe('http://typo.local');
    expect(api.callsTo('PUT /api/integrations/STASH')).toHaveLength(0);
  });

  it('runs one action at a time', async () => {
    let finish!: (value: unknown) => void;
    const { button, press } = await open({
      'PUT /api/integrations/STASH': () => new Promise((resolve) => (finish = resolve)),
    });
    const other = button('Save & Test', byTestId('integration-WHISPARR'));
    await press('Save only', byTestId('integration-STASH'));
    expect(button('Saving...', byTestId('integration-STASH')).element.disabled).toBe(true);
    expect(other.element.disabled).toBe(true);
    expect(button('Reset all integrations').element.disabled).toBe(true);

    finish(reply(500));
    await settle();
    expect(other.element.disabled).toBe(false);
    expect(toasts()).toEqual(['Failed to save Stash.']);
  });

  it('resets an integration after a confirmation', async () => {
    const RESET = 'DELETE /api/integrations/STASH';
    const { api, press, accept, url } = await open({ [RESET]: buildEmptyIntegration('STASH') });
    await press('Reset Stash Integration');
    expect(document.body.textContent).toContain('Reset Stash Integration?');
    expect(api.callsTo(RESET)).toHaveLength(0);
    await accept();
    expect(api.callsTo(RESET)).toHaveLength(1);
    expect(toasts()).toEqual(['Stash was reset.']);
    expect(url()).toBe('/settings/integrations');
  });

  it.each([
    ['Reset catalog setup', 'DELETE /api/integrations/STASHDB'],
    ['Reset all integrations', 'DELETE /api/integrations'],
  ])('returns to setup after "%s"', async (label, route) => {
    const { api, press, accept, url } = await open({ [route]: [] });
    await press(label);
    api.routes['GET /api/setup/status'] = {
      ...buildSetupStatus({ catalog: false }),
      catalogProvider: null,
    };
    await accept();
    expect(api.callsTo(route)).toHaveLength(1);
    expect(url()).toBe('/setup');
  });

  it('saves what automatic requests use, and says what is missing', async () => {
    const chosen = { rootFolderPath: '/data', qualityProfileId: 4 };
    const { api, wrapper } = await open({
      [SAVE_DEFAULTS]: { ...OPTIONS, defaults: chosen },
    });
    const form = wrapper.get('.auto-request-defaults form');
    await form.trigger('submit');
    expect(form.text()).toContain('Select a root folder.');
    expect(form.text()).toContain('Select a quality profile.');
    expect(api.callsTo(SAVE_DEFAULTS)).toHaveLength(0);

    field(wrapper, Select, 'auto-request-root-label').vm.$emit('update:modelValue', '/data');
    field(wrapper, Select, 'auto-request-quality-label').vm.$emit('update:modelValue', 4);
    await form.trigger('submit');
    await settle();
    expect(api.callsTo(SAVE_DEFAULTS)[0].body).toEqual(chosen);
    expect(toasts()).toEqual(['Automatic request settings saved.']);
  });

  it('offers no automatic requests until Whisparr is ready', async () => {
    const { api, wrapper } = await open({
      [LIST]: [ALL[0], buildIntegration('WHISPARR', { status: 'ERROR' }), ALL[2]],
    });
    expect(wrapper.find('.auto-request-defaults').exists()).toBe(false);
    expect(api.callsTo(DEFAULTS)).toHaveLength(0);
  });

  it('refreshes without losing what was typed', async () => {
    const { wrapper, press } = await open();
    const name = wrapper.get<HTMLInputElement>(`${byTestId('integration-STASH')} .p-inputtext`);
    await name.setValue('Typed');
    await press('Refresh health');
    expect(name.element.value).toBe('Typed');
  });
});
