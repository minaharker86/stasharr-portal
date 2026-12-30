import { flushPromises } from '@vue/test-utils';
import type { SceneRequestOptions } from '../../core/api/discover.types';
import { reply, stubApi } from '../../testing/api';
import { buildScene, buildScenesFeed, signedInRoutes } from '../../testing/fixtures';
import { mountApp } from '../../testing/mount-app';
import { pressEscape, useRealTransitions } from '../../testing/open-page';

const OPTIONS = 'GET /api/requests/scene-1/options';
const SUBMIT = 'POST /api/requests/scene-1';

const buildOptions = (overrides: Partial<SceneRequestOptions> = {}): SceneRequestOptions => ({
  scene: { stashId: 'scene-1', title: 'Scene Title', studio: null },
  defaults: { monitored: true, searchForMovie: false },
  rootFolders: [
    { id: 1, path: '/offline', accessible: false },
    { id: 2, path: '/data', accessible: true },
  ],
  qualityProfiles: [
    { id: 4, name: 'HD' },
    { id: 5, name: 'UHD' },
  ],
  tags: [{ id: 9, label: 'stasharr' }],
  ...overrides,
});

describe('scene request dialog', () => {
  async function open(routes: Record<string, unknown> = {}) {
    const api = stubApi({
      ...signedInRoutes(),
      'GET /api/scenes': buildScenesFeed([
        buildScene(),
        buildScene({ id: 'scene-2', title: 'Second Scene' }),
      ]),
      [OPTIONS]: buildOptions(),
      [SUBMIT]: { accepted: true },
      ...routes,
    });
    const { wrapper } = await mountApp('/scenes');
    await vi.dynamicImportSettled();
    await flushPromises();

    const dialog = () => wrapper.find('.request-dialog');
    const request = async (index = 0) => {
      await wrapper.findAll('.request-cta')[index]!.trigger('click');
      await flushPromises();
    };
    const click = async (label: string) => {
      const button = dialog()
        .findAll('button')
        .find((candidate) => candidate.text() === label);
      expect(button, label).toBeDefined();
      await button!.trigger('click');
      if (button!.attributes('type') === 'submit' && !button!.attributes('disabled')) {
        await dialog().get('form').trigger('submit');
      }
      await flushPromises();
    };
    await request();
    return { api, wrapper, dialog, request, click };
  }

  it('sends the defaults with the first usable folder, and marks the scene', async () => {
    const { api, wrapper, dialog, click } = await open();
    expect(dialog().text()).toContain('Scene Title');
    expect(dialog().text()).toContain('/data');
    expect(dialog().attributes('aria-labelledby')).toBe('request-dialog-title');

    await click('Submit Request');
    expect(api.callsTo(SUBMIT).map((call) => call.body)).toEqual([
      {
        monitored: true,
        rootFolderPath: '/data',
        searchForMovie: false,
        qualityProfileId: 4,
        tags: [],
      },
    ]);
    expect(dialog().exists()).toBe(false);
    expect(document.querySelector('.p-toast')?.textContent).toContain('Scene request submitted');
    expect(wrapper.findAll('.request-cta')).toHaveLength(1);
    expect(wrapper.get('.footer-status-badge').text()).toBe('Requested');
  });

  it('sends changed switches', async () => {
    const { api, dialog, click } = await open();
    await dialog().get('#request-monitored').setValue(false);
    await dialog().get('#request-search-now').setValue(true);
    await click('Submit Request');
    expect(api.callsTo(SUBMIT)[0]?.body).toMatchObject({ monitored: false, searchForMovie: true });
  });

  it('hides the tags when Whisparr has none', async () => {
    const { dialog } = await open({ [OPTIONS]: buildOptions({ tags: [] }) });
    expect(dialog().text()).toContain('Quality Profile');
    expect(dialog().text()).not.toContain('Tags');
  });

  it.each([
    ['qualityProfiles', 'Whisparr has no quality profile.'],
    ['rootFolders', 'Whisparr has no root folder.'],
  ])('explains why it cannot submit without %s', async (key, message) => {
    const { api, dialog, click } = await open({ [OPTIONS]: buildOptions({ [key]: [] }) });
    expect(dialog().text()).not.toContain(message);
    await click('Submit Request');
    expect(dialog().text()).toContain(message);
    expect(api.callsTo(SUBMIT)).toHaveLength(0);
  });

  it('stays open while submitting, and keeps the form after a failure', async () => {
    useRealTransitions();
    let answer: (value: unknown) => void = () => {};
    const { api, dialog, click } = await open({
      [SUBMIT]: () => new Promise((resolve) => (answer = resolve)),
    });
    await dialog().get('#request-monitored').setValue(false);
    await click('Submit Request');
    await click('Submitting...');
    await click('Close');
    await click('Cancel');
    pressEscape();
    await flushPromises();
    expect(api.callsTo(SUBMIT)).toHaveLength(1);
    expect(dialog().exists()).toBe(true);

    answer(reply(502, { message: 'Whisparr is unavailable.' }));
    await flushPromises();
    expect(dialog().text()).toContain('Whisparr is unavailable.');
    expect(dialog().get<HTMLInputElement>('#request-monitored').element.checked).toBe(false);
    pressEscape();
    await vi.waitFor(() => expect(dialog().exists()).toBe(false));
  });

  it('explains when the options fail, and loads them again next time', async () => {
    const { api, dialog, click, request } = await open({ [OPTIONS]: reply(502) });
    expect(dialog().text()).toContain('Failed to load request options from the API.');
    await click('Close');
    api.routes[OPTIONS] = buildOptions();
    await request();
    expect(dialog().text()).toContain('Submit Request');
  });

  it('ignores options that arrive for a scene that was closed', async () => {
    let answer: (value: unknown) => void = () => {};
    const { dialog, click, request } = await open({
      [OPTIONS]: () => new Promise((resolve) => (answer = resolve)),
      'GET /api/requests/scene-2/options': buildOptions({
        rootFolders: [{ id: 3, path: '/second', accessible: true }],
      }),
    });
    expect(dialog().text()).toContain('Loading request options...');
    await click('Close');
    await request(1);
    answer(buildOptions());
    await flushPromises();
    expect(dialog().text()).toContain('Second Scene');
    expect(dialog().text()).toContain('/second');
  });
});
