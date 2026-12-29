import type { IntegrationResponse } from '../../core/api/integrations.types';
import type { SetupStatusResponse } from '../../core/api/setup.types';
import { reply } from '../../testing/api';
import { buildEmptyIntegration, buildIntegration, buildSetupStatus } from '../../testing/fixtures';
import { byTestId, openPage, settle, toasts } from '../../testing/open-page';

const NOTHING_READY: SetupStatusResponse = {
  ...buildSetupStatus({ stash: false, catalog: false, whisparr: false }),
  catalogProvider: null,
};
const NOTHING_SAVED = (['STASH', 'WHISPARR', 'STASHDB', 'FANSDB'] as const).map(
  buildEmptyIntegration,
);

describe('setup page', () => {
  async function open(
    status: SetupStatusResponse,
    integrations: IntegrationResponse[],
    routes: Record<string, unknown> = {},
  ) {
    const page = await openPage('/setup', {
      'GET /api/setup/status': status,
      'GET /api/integrations': integrations,
      ...routes,
    });
    const { wrapper } = page;
    const titled = (selector: string, heading: string, title: string) => {
      const found = wrapper
        .findAll(selector)
        .find((element) => element.find(heading).text() === title);
      expect(found, title).toBeDefined();
      return found!;
    };
    const card = (title: string) => titled('.card', 'h2', title);
    const press = async (title: string, label: string) => {
      const button = card(title)
        .findAll('button')
        .find((candidate) => candidate.text() === label);
      expect(button, label).toBeDefined();
      await button!.trigger('click');
      await settle();
    };
    return {
      ...page,
      card,
      press,
      check: (title: string) => titled('.checklist-item', 'h3', title).text(),
      cards: () => wrapper.findAll('.card h2').map((heading) => heading.text()),
      overview: () => wrapper.get('.overview').text(),
    };
  }

  it('shows the progress and lets someone choose a provider', async () => {
    const { overview, check, card, cards, wrapper } = await open(NOTHING_READY, NOTHING_SAVED);
    expect(cards()).toEqual(['StashDB', 'FansDB', 'Stash', 'Whisparr']);
    expect(overview()).toContain('0 of 3 required services ready');
    expect(overview()).toContain('Next step: choose a catalog provider and run Save & Test.');
    expect(check('Catalog provider')).toContain('Choose StashDB or FansDB');
    expect(card('Stash').text()).toContain('Not Saved');
    expect(card('Stash').text()).toContain('then Save & Test to continue setup.');
    expect(wrapper.find(byTestId('setup-bootstrap-handoff')).exists()).toBe(false);
  });

  it('shows the state of each service', async () => {
    const { overview, check, card } = await open(
      buildSetupStatus({ stash: false, catalog: false }),
      [
        buildIntegration('STASH', {
          status: 'ERROR',
          lastHealthyAt: null,
          lastErrorMessage: 'bad credentials',
        }),
        buildIntegration('WHISPARR'),
        buildIntegration('STASHDB', { status: 'NOT_CONFIGURED', lastHealthyAt: null }),
      ],
    );
    expect(overview()).toContain('1 of 3 required services ready');
    expect(check('Catalog provider')).toContain('Saved');
    expect(check('Stash')).toContain('Test Failed');
    expect(check('Whisparr')).toContain('Ready');
    expect(card('StashDB').text()).toContain('still needs a successful test');
    expect(card('Stash').text()).toContain('bad credentials');
  });

  it('keeps the chosen provider until catalog setup is reset', async () => {
    const { api, press, cards, overview } = await open(
      { ...buildSetupStatus({ catalog: false }), catalogProvider: 'FANSDB' },
      [
        buildIntegration('STASH'),
        buildIntegration('WHISPARR'),
        buildIntegration('FANSDB', { status: 'ERROR' }),
      ],
      { 'DELETE /api/integrations/FANSDB': buildEmptyIntegration('FANSDB') },
    );
    expect(cards()).toEqual(['FansDB', 'Stash', 'Whisparr']);
    expect(overview()).toContain('Next step: repair FansDB and run Save & Test again.');

    api.routes['GET /api/setup/status'] = NOTHING_READY;
    await press('FansDB', 'Reset catalog setup');
    expect(cards()).toEqual(['StashDB', 'FansDB', 'Stash', 'Whisparr']);
    expect(toasts()).toEqual(['Catalog setup was reset.']);
  });

  it('saves, tests and finishes setup', async () => {
    const saved = buildIntegration('WHISPARR');
    const { api, card, press, wrapper, url } = await open(
      buildSetupStatus({ whisparr: false }),
      [buildIntegration('STASH'), buildEmptyIntegration('WHISPARR'), buildIntegration('STASHDB')],
      { 'PUT /api/integrations/WHISPARR': saved, 'POST /api/integrations/WHISPARR/test': saved },
    );
    const [name, baseUrl, apiKey] = card('Whisparr').findAll('.p-inputtext');
    await name.setValue(' Remote ');
    await baseUrl.setValue('http://whisparr.local');
    await apiKey.setValue('token-123');
    api.routes['GET /api/setup/status'] = buildSetupStatus();
    await press('Whisparr', 'Save & Test');

    const payload = {
      enabled: true,
      name: 'Remote',
      baseUrl: 'http://whisparr.local',
      apiKey: 'token-123',
    };
    expect(api.callsTo('PUT /api/integrations/WHISPARR')[0].body).toEqual(payload);
    expect(api.callsTo('POST /api/integrations/WHISPARR/test')[0].body).toEqual(payload);
    expect(toasts()).toEqual(['Whisparr is ready.']);

    const panel = wrapper.get(byTestId('setup-complete-panel'));
    expect(panel.text()).toContain('Sync All');
    expect(panel.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/home',
      '/settings/indexing',
      '/scenes',
    ]);
    expect(url()).toBe('/setup');
  });

  it('keeps what was typed for another service', async () => {
    const saved = buildIntegration('STASH', { status: 'NOT_CONFIGURED', lastHealthyAt: null });
    const { card, press } = await open(NOTHING_READY, NOTHING_SAVED, {
      'PUT /api/integrations/STASH': saved,
    });
    await card('Whisparr').findAll('.p-inputtext')[1].setValue('http://typed.local');
    await card('Stash').findAll('.p-inputtext')[1].setValue('http://stash.local');
    await press('Stash', 'Save only');
    expect(card('Stash').text()).toContain('Run Save & Test to verify readiness.');
    expect(card('Whisparr').findAll<HTMLInputElement>('.p-inputtext')[1].element.value).toBe(
      'http://typed.local',
    );
  });

  it.each([
    ['', 'Enter the base URL.'],
    ['localhost:9999', 'Enter a full URL, such as http://localhost:9999.'],
  ])('explains the base URL %j', async (url, message) => {
    const { api, card, press } = await open(NOTHING_READY, NOTHING_SAVED);
    await card('Stash').findAll('.p-inputtext')[1].setValue(url);
    await press('Stash', 'Save & Test');
    expect(card('Stash').get('.p-message').text()).toBe(message);
    expect(api.callsTo('PUT /api/integrations/STASH')).toHaveLength(0);
  });

  it('offers a retry when loading fails', async () => {
    const { api, wrapper, cards } = await open(NOTHING_READY, [], {
      'GET /api/integrations': reply(500),
    });
    expect(wrapper.text()).toContain('Failed to load setup data from the API.');
    api.routes['GET /api/integrations'] = NOTHING_SAVED;
    await wrapper.get('.retry-button').trigger('click');
    await settle();
    expect(cards()).toHaveLength(4);
  });
});
