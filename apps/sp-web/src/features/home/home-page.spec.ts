import Select from 'primevue/select';
import type { HomeRailConfig, HomeRailItem } from '../../core/api/home.types';
import { reply } from '../../testing/api';
import {
  buildRuntimeHealth,
  buildScene,
  buildScenesFeed,
  buildSetupStatus,
} from '../../testing/fixtures';
import { byTestId, field, openPage, settle } from '../../testing/open-page';

const RAILS = 'GET /api/home/rails';
const SCENES = 'GET /api/scenes';
const ITEMS = 'GET /api/home/rails/local/items';

const shared = {
  key: null,
  kind: 'CUSTOM',
  contentType: 'SCENES',
  subtitle: null,
  enabled: true,
  editable: true,
  deletable: true,
} as const;
const CATALOG: HomeRailConfig = {
  ...shared,
  id: 'catalog',
  source: 'STASHDB',
  title: 'Discovery Rail',
  sortOrder: 0,
  config: {
    sort: 'DATE',
    direction: 'DESC',
    favorites: 'ALL',
    tagIds: ['tag-1'],
    tagNames: ['Tag One'],
    tagMode: 'AND',
    studioIds: ['studio-1'],
    studioNames: ['Studio One'],
    limit: 16,
  },
};
const LOCAL: HomeRailConfig = {
  ...shared,
  id: 'local',
  source: 'STASH',
  title: 'Library Rail',
  sortOrder: 1,
  config: {
    sort: 'CREATED_AT',
    direction: 'DESC',
    titleQuery: 'archive',
    tagIds: [],
    tagNames: [],
    tagMode: null,
    studioIds: ['studio-2'],
    studioNames: ['Archive'],
    favoritePerformersOnly: true,
    favoriteStudiosOnly: false,
    favoriteTagsOnly: true,
    limit: 12,
  },
};
const LOCAL_ITEM: HomeRailItem = {
  ...buildScene({ id: 'local-1', title: 'Library Scene', status: { state: 'AVAILABLE' } }),
  source: 'STASH',
  requestable: false,
  viewUrl: 'http://stash.local/scenes/1',
};

describe('home page', () => {
  async function open(routes: Record<string, unknown> = {}) {
    // The API may return the rails in any order.
    const page = await openPage('/home', {
      [RAILS]: [LOCAL, CATALOG],
      [SCENES]: buildScenesFeed(),
      [ITEMS]: { items: [LOCAL_ITEM], message: null },
      ...routes,
    });
    const { wrapper } = page;
    const press = async (label: string, inside = '.home-page') => {
      const button = wrapper
        .get(inside)
        .findAll('button')
        .find((candidate) => candidate.text() === label);
      expect(button, label).toBeDefined();
      await button!.trigger('click');
      await settle();
    };
    const isDisabled = (label: string) =>
      wrapper
        .get('.editor-shell')
        .findAll<HTMLButtonElement>('button')
        .filter((button) => button.text() === label)
        .every((button) => button.element.disabled);
    return {
      ...page,
      press,
      isDisabled,
      titles: () => wrapper.findAll('.rail-section h2').map((heading) => heading.text()),
      submit: async () => {
        await wrapper.get('.rail-form-shell').trigger('submit');
        await settle();
      },
    };
  }

  it('loads each rail from its own source', async () => {
    const { api, wrapper, titles } = await open();
    expect(titles()).toEqual(['Discovery Rail', 'Library Rail']);
    expect(api.callsTo(SCENES).map(({ params }) => params)).toEqual([
      {
        page: '1',
        perPage: '16',
        sort: 'DATE',
        direction: 'DESC',
        favorites: 'ALL',
        tagIds: 'tag-1',
        tagMode: 'AND',
        studioIds: 'studio-1',
      },
    ]);
    const links = wrapper.findAll('.see-all-link').map((link) => {
      const { pathname, searchParams } = new URL(link.attributes('href')!, 'http://app.local');
      return { pathname, ...Object.fromEntries(searchParams) };
    });
    expect(links).toEqual([
      {
        pathname: '/scenes',
        sort: 'DATE',
        dir: 'DESC',
        fav: 'ALL',
        mode: 'AND',
        tags: 'tag-1',
        tagNames: 'Tag One',
        studios: 'studio-1',
        studioNames: 'Studio One',
      },
      {
        pathname: '/library',
        sort: 'CREATED_AT',
        dir: 'DESC',
        query: 'archive',
        studios: 'studio-2',
        studioNames: 'Archive',
        favoritePerformersOnly: '1',
        favoriteTagsOnly: '1',
      },
    ]);
  });

  it('links the cards and marks a requested scene', async () => {
    const { wrapper } = await open();
    const links = wrapper.findAll('.rail-card .media-link-stretch');
    expect(links.map((link) => link.attributes('href'))).toEqual([
      '/scene/scene-1?returnTo=/home',
      'http://stash.local/scenes/1',
    ]);
    expect(wrapper.findAll('.request-cta')).toHaveLength(1);
    wrapper.findComponent({ name: 'SceneRequestDialog' }).vm.$emit('submitted', 'scene-1');
    await settle();
    expect(wrapper.findAll('.request-cta')).toHaveLength(0);
  });

  it('shows the other rails when one fails', async () => {
    const { wrapper, titles } = await open({ [SCENES]: reply(500) });
    expect(titles()).toEqual(['Discovery Rail', 'Library Rail']);
    expect(wrapper.get('.rail-state').text()).toBe('Unable to load Discovery Rail right now.');
    expect(wrapper.findAll('.rail-card')).toHaveLength(1);
  });

  it('shows each rail as soon as it arrives', async () => {
    let finish!: (feed: unknown) => void;
    const slow = new Promise((resolve) => (finish = resolve));
    const { wrapper, titles, press } = await open({ [SCENES]: () => slow });

    expect(titles()).toEqual(['Discovery Rail', 'Library Rail']);
    const [discovery, library] = wrapper.findAll('.rail-section');
    expect(discovery!.get('[role="status"]').text()).toBe('Loading Discovery Rail...');
    expect(library!.text()).toContain('Library Scene');
    await press('Customize Home');
    expect(wrapper.find('.editor-shell').exists()).toBe(true);

    finish(buildScenesFeed([]));
    await settle();
    expect(titles()).toEqual(['Library Rail']);
  });

  it('guides someone whose rails are empty', async () => {
    const { wrapper } = await open({
      [SCENES]: buildScenesFeed([]),
      [ITEMS]: { items: [], message: null },
    });
    expect(wrapper.text()).toContain('Home is waiting for useful scene data');
    expect(wrapper.text()).toContain('Run the initial indexing sync');
  });

  it('warns when a service is down', async () => {
    const { wrapper } = await open({
      'POST /api/health/runtime/refresh': buildRuntimeHealth('STASH'),
    });
    expect(wrapper.get(byTestId('home-readiness-alert')).text()).toContain('Home data is degraded');
  });

  it('offers a retry when the rails cannot be loaded', async () => {
    const { api, press, titles } = await open({ [RAILS]: reply(500) });
    api.routes[RAILS] = [CATALOG];
    await press('Retry');
    expect(titles()).toEqual(['Discovery Rail']);
  });

  it('saves the order and the enabled rails together', async () => {
    const PUT = 'PUT /api/home/rails';
    const { api, wrapper, press, isDisabled, titles } = await open({
      [PUT]: [
        { ...LOCAL, sortOrder: 0 },
        { ...CATALOG, sortOrder: 1, enabled: false },
      ],
    });
    await press('Customize Home');
    expect(isDisabled('Save Order & Enabled State')).toBe(true);
    await press('Move Down', byTestId('rail-catalog'));
    await wrapper.get(`${byTestId('rail-catalog')} input`).setValue(false);
    expect(isDisabled('Add Rail')).toBe(true);
    expect(isDisabled('Edit')).toBe(true);

    await press('Save Order & Enabled State');
    expect(api.callsTo(PUT)[0].body).toEqual({
      rails: [
        { id: 'local', enabled: true },
        { id: 'catalog', enabled: false },
      ],
    });
    expect(titles()).toEqual(['Library Rail']);
    expect(wrapper.find('.editor-shell').exists()).toBe(false);
  });

  it('creates a rail of the local library', async () => {
    const POST = 'POST /api/home/rails';
    const { api, wrapper, press, isDisabled, submit } = await open({ [POST]: LOCAL });
    await press('Customize Home');
    await press('Add Rail');
    expect(isDisabled('Move Down')).toBe(true);
    const source = field(wrapper, Select, 'home-rail-source-label');
    expect(source.props('options')!.map(({ value }) => value)).toEqual(['STASHDB', 'STASH']);
    source.vm.$emit('update:modelValue', 'STASH');
    await settle();
    await wrapper.get('[name="title"]').setValue(' Newest ');
    await wrapper.get('[name="titleQuery"]').setValue('archive');
    await wrapper.get('[aria-labelledby="home-rail-favoriteTagsOnly-label"]').setValue(true);
    await submit();
    expect(api.callsTo(POST)[0].body).toEqual({
      source: 'STASH',
      title: 'Newest',
      subtitle: null,
      enabled: true,
      config: {
        sort: 'CREATED_AT',
        direction: 'DESC',
        titleQuery: 'archive',
        tagIds: [],
        tagNames: [],
        tagMode: null,
        studioIds: [],
        studioNames: [],
        favoritePerformersOnly: false,
        favoriteStudiosOnly: false,
        favoriteTagsOnly: true,
        limit: 16,
      },
    });
    expect(api.callsTo(RAILS)).toHaveLength(2);
    expect(wrapper.find('.rail-form-shell').exists()).toBe(false);
    expect(wrapper.find('.editor-shell').exists()).toBe(true);
  });

  it('changes a rail without losing its filters', async () => {
    const PATCH = 'PATCH /api/home/rails/catalog';
    const { api, wrapper, press, submit } = await open({ [PATCH]: CATALOG });
    await press('Customize Home');
    await press('Edit', byTestId('rail-catalog'));
    expect(field(wrapper, Select, 'home-rail-source-label').props('disabled')).toBe(true);
    await wrapper.get('[name="title"]').setValue('Renamed');
    await submit();
    expect(api.callsTo(PATCH)[0].body).toEqual({
      source: 'STASHDB',
      title: 'Renamed',
      subtitle: null,
      enabled: true,
      config: CATALOG.config,
    });
  });

  it.each([
    ['title', ' ', 'A title is required for custom Home rails.'],
    ['limit', '', 'The item limit must be a whole number from 6 to 30.'],
    ['limit', '31', 'The item limit must be a whole number from 6 to 30.'],
    ['limit', '7.5', 'The item limit must be a whole number from 6 to 30.'],
  ])('explains an invalid %s (%j)', async (name, value, message) => {
    const { wrapper, press, submit } = await open();
    await press('Customize Home');
    await press('Edit', byTestId('rail-catalog'));
    await wrapper.get(`[name="${name}"]`).setValue(value);
    await submit();
    expect(wrapper.findAll('.rail-form-shell .p-message').map((item) => item.text())).toEqual([
      message,
    ]);
  });

  it('deletes a rail after a confirmation', async () => {
    const DELETE = 'DELETE /api/home/rails/catalog';
    const { api, press, titles } = await open({ [DELETE]: reply(204) });
    await press('Customize Home');
    await press('Delete', byTestId('rail-catalog'));
    expect(api.callsTo(DELETE)).toHaveLength(0);
    api.routes[RAILS] = [LOCAL];
    document.querySelector<HTMLElement>('.p-confirmdialog-accept-button')!.click();
    await settle();
    expect(api.callsTo(DELETE)).toHaveLength(1);
    expect(titles()).toEqual(['Library Rail']);
  });

  it('says so when every rail is off', async () => {
    const { wrapper } = await open({
      'GET /api/setup/status': buildSetupStatus(),
      [RAILS]: [{ ...CATALOG, enabled: false }],
    });
    expect(wrapper.text()).toContain('No Home rails are enabled');
  });
});
