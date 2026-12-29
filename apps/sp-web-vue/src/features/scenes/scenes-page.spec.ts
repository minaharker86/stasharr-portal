import { flushPromises, type VueWrapper } from '@vue/test-utils';
import MultiSelect from 'primevue/multiselect';
import Select from 'primevue/select';
import { reply, stubApi } from '../../testing/api';
import {
  buildRuntimeHealth,
  buildScene,
  buildScenesFeed,
  signedInRoutes,
} from '../../testing/fixtures';
import { setNearEnd } from '../../testing/intersection-observer';
import { mountApp } from '../../testing/mount-app';

const FEED = 'GET /api/scenes';
const TAGS = 'GET /api/scenes/tags';
const STUDIOS = 'GET /api/performers/studios';
const HEALTH = 'POST /api/health/runtime/refresh';
const DEFAULT_PARAMS = {
  page: '1',
  perPage: '24',
  sort: 'TRENDING',
  direction: 'DESC',
  tagMode: 'OR',
};
const byTestId = (id: string) => `[data-testid="${id}"]`;

/** Finds a PrimeVue field by the id of its label. */
function field(wrapper: VueWrapper, type: typeof MultiSelect | typeof Select, labelId: string) {
  const found = wrapper
    .findAllComponents(type as typeof Select)
    .find((select) => select.html().includes(`aria-labelledby="${labelId}"`));
  expect(found, labelId).toBeDefined();
  return found!;
}

async function open(path = '/scenes', routes: Record<string, unknown> = {}) {
  const api = stubApi({ ...signedInRoutes(), [FEED]: buildScenesFeed(), ...routes });
  const page = await mountApp(path);
  await vi.dynamicImportSettled();
  await flushPromises();
  const { router } = page;
  return {
    api,
    ...page,
    /** The parameters of every request for scenes. */
    requests: () => api.callsTo(FEED).map((call) => call.params),
    url: () => router.currentRoute.value.fullPath,
  };
}

describe('scenes page', () => {
  it('starts with trending scenes', async () => {
    const { wrapper, requests, url } = await open();
    expect(requests()).toEqual([DEFAULT_PARAMS]);
    expect(url()).toBe('/scenes');
    expect(wrapper.get('.state').text()).toBe('Total scenes: 1');
    expect(wrapper.get('.reset-filters-button').attributes('disabled')).toBeDefined();
    expect(wrapper.get('.grid .media-link-stretch').attributes('href')).toBe(
      '/scene/scene-1?returnTo=/scenes',
    );
  });

  it('reads the filters from the address and clears them', async () => {
    const { wrapper, router, requests, url } = await open(
      '/scenes?sort=DATE&dir=ASC&fav=ALL&mode=AND&title=beach&tags=t1,t2&tagNames=Tag One,Tag Two' +
        '&studios=s1&studioNames=Studio One&keep=1',
    );
    expect(requests()).toEqual([
      {
        page: '1',
        perPage: '24',
        sort: 'DATE',
        direction: 'ASC',
        tagMode: 'AND',
        favorites: 'ALL',
        tagIds: 't1,t2',
        studioIds: 's1',
        title: 'beach',
      },
    ]);
    expect(wrapper.findAll('.p-chip').map((chip) => chip.text())).toEqual([
      'Studio One',
      'Tag One',
      'Tag Two',
    ]);
    expect(wrapper.get<HTMLInputElement>('.title-input').element.value).toBe('beach');

    await wrapper.get('.reset-filters-button').trigger('click');
    await flushPromises();
    expect(url()).toBe('/scenes?keep=1');
    expect(requests().slice(1)).toEqual([DEFAULT_PARAMS]);
    expect(wrapper.get<HTMLInputElement>('.title-input').element.value).toBe('');

    router.back();
    await flushPromises();
    expect(requests().at(-1)).toMatchObject({ sort: 'DATE', title: 'beach' });
    expect(wrapper.get<HTMLInputElement>('.title-input').element.value).toBe('beach');
  });

  it('ignores unknown values and removes old library filters', async () => {
    const { requests, url } = await open(
      '/scenes?sort=NOPE&lifecycle=X&availability=IN_LIBRARY&stashFavTags=1',
    );
    expect(requests()).toEqual([DEFAULT_PARAMS]);
    expect(url()).toBe('/scenes?sort=NOPE');
  });

  it('keeps every choice in the address and loads again', async () => {
    const { wrapper, requests, url } = await open();
    field(wrapper, Select, 'scenes-sort-label').vm.$emit('update:modelValue', 'TITLE');
    await flushPromises();
    expect(url()).toBe('/scenes?sort=TITLE');

    await wrapper.get('.sort-direction-toggle').trigger('click');
    await flushPromises();
    expect(url()).toBe('/scenes?sort=TITLE&dir=ASC');
    expect(wrapper.get('.sort-direction-toggle').attributes('aria-label')).toContain('ascending.');

    field(wrapper, Select, 'scenes-favorites-label').vm.$emit('update:modelValue', 'STUDIO');
    await flushPromises();
    expect(requests()).toHaveLength(4);
    expect(requests().at(-1)).toMatchObject({
      sort: 'TITLE',
      direction: 'ASC',
      favorites: 'STUDIO',
    });

    field(wrapper, Select, 'scenes-sort-label').vm.$emit('update:modelValue', 'TRENDING');
    await flushPromises();
    expect(url()).toBe('/scenes?dir=ASC&fav=STUDIO');
  });

  it('does not load again when only the tag matching changes', async () => {
    const { wrapper, requests, url } = await open();
    const mode = wrapper
      .findAllComponents(Select)
      .find((select) => select.classes().includes('tag-mode-select'))!;
    mode.vm.$emit('update:modelValue', 'AND');
    await flushPromises();
    expect(url()).toBe('/scenes?mode=AND');
    expect(requests()).toHaveLength(1);
    expect(wrapper.get('.reset-filters-button').attributes('disabled')).toBeUndefined();
  });

  it('searches by title after a pause in typing', async () => {
    const { wrapper, requests, url } = await open();
    vi.useFakeTimers();
    const input = wrapper.get('.title-input');
    expect(input.attributes('maxlength')).toBe('200');
    await input.setValue('  bea');
    await vi.advanceTimersByTimeAsync(100);
    await input.setValue('  beach ');
    await vi.advanceTimersByTimeAsync(200);
    expect(requests()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(requests().slice(1)).toEqual([{ ...DEFAULT_PARAMS, title: 'beach' }]);
    expect(url()).toBe('/scenes?title=beach');
    // The spaces stay while someone is typing.
    expect(wrapper.get<HTMLInputElement>('.title-input').element.value).toBe('  beach ');
  });

  it('does not search for a title that was cleared or left behind', async () => {
    const { wrapper, router, requests, url } = await open();
    vi.useFakeTimers();
    await wrapper.get('.title-input').setValue('beach');
    await wrapper.get('.reset-filters-button').trigger('click');
    await vi.advanceTimersByTimeAsync(500);
    expect(requests()).toHaveLength(1);

    await wrapper.get('.title-input').setValue('beach');
    await router.push('/library');
    await vi.advanceTimersByTimeAsync(500);
    expect(url()).toBe('/library');
    expect(requests()).toHaveLength(1);
  });

  it('does not load again when leaving a filtered page', async () => {
    const { router, requests } = await open('/scenes?sort=TITLE');
    await router.push('/library');
    await flushPromises();
    expect(requests()).toHaveLength(1);
  });

  it('finds and selects tags', async () => {
    const { wrapper, api, requests, url } = await open('/scenes?tags=t1&tagNames=Tag One', {
      [TAGS]: [{ id: 't2', name: 'Tag, Two', description: null, aliases: [] }],
    });
    const tags = field(wrapper, MultiSelect, 'scenes-tags-label');
    expect(tags.props('emptyMessage')).toBe('Type to search tags.');
    vi.useFakeTimers();
    tags.vm.$emit('filter', { value: ' tag' });
    await vi.advanceTimersByTimeAsync(300);
    expect(api.callsTo(TAGS).map((call) => call.params)).toEqual([{ query: 'tag' }]);
    expect(tags.props('options')).toEqual([
      { id: 't1', name: 'Tag One' },
      { id: 't2', name: 'Tag, Two' },
    ]);

    tags.vm.$emit('update:modelValue', ['t1', 't2']);
    await vi.advanceTimersByTimeAsync(0);
    expect(decodeURIComponent(url())).toBe('/scenes?tags=t1,t2&tagNames=Tag+One,Tag+Two');
    expect(requests().at(-1)).toMatchObject({ tagIds: 't1,t2' });

    tags.vm.$emit('hide');
    await flushPromises();
    expect(tags.props('options')).toHaveLength(2);
    tags.vm.$emit('update:modelValue', []);
    await vi.advanceTimersByTimeAsync(0);
    expect(url()).toBe('/scenes');
  });

  it('finds and selects studios in their networks', async () => {
    const { wrapper, url } = await open('/scenes?studios=s9&studioNames=Other', {
      [STUDIOS]: [{ id: 's1', name: 'Net', childStudios: [{ id: 's2', name: 'Child' }] }],
    });
    const studios = field(wrapper, MultiSelect, 'scenes-studios-label');
    vi.useFakeTimers();
    studios.vm.$emit('filter', { value: 'net' });
    await vi.advanceTimersByTimeAsync(300);
    expect(studios.props('options')).toEqual([
      { label: 'Selected', items: [{ id: 's9', name: 'Other' }] },
      {
        label: 'Net',
        items: [
          { id: 's1', name: 'Net (Network)' },
          { id: 's2', name: 'Child' },
        ],
      },
    ]);
    studios.vm.$emit('update:modelValue', ['s9', 's1']);
    await vi.advanceTimersByTimeAsync(0);
    expect(decodeURIComponent(url())).toBe('/scenes?studios=s9,s1&studioNames=Other,Net');
  });

  it('explains a failed search, and tries the same words again', async () => {
    const { wrapper, api } = await open('/scenes', { [TAGS]: reply(502) });
    const tags = field(wrapper, MultiSelect, 'scenes-tags-label');
    vi.useFakeTimers();
    for (const count of [1, 2]) {
      tags.vm.$emit('filter', { value: 'tag' });
      await vi.advanceTimersByTimeAsync(300);
      expect(api.callsTo(TAGS)).toHaveLength(count);
      expect(tags.props('emptyFilterMessage')).toBe('Failed to load tags.');
      expect(tags.props('loading')).toBe(false);
    }
  });

  it('ignores the results of an outdated search', async () => {
    const pending: ((tags: unknown) => void)[] = [];
    const { wrapper } = await open('/scenes', {
      [TAGS]: () => new Promise((resolve) => pending.push(resolve)),
    });
    const tags = field(wrapper, MultiSelect, 'scenes-tags-label');
    vi.useFakeTimers();
    for (const value of ['a', 'ab']) {
      tags.vm.$emit('filter', { value });
      await vi.advanceTimersByTimeAsync(300);
    }
    pending[1]!([{ id: 'new', name: 'New' }]);
    await vi.advanceTimersByTimeAsync(0);
    pending[0]!([{ id: 'old', name: 'Old' }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(tags.props('options')).toEqual([{ id: 'new', name: 'New' }]);
    expect(tags.props('loading')).toBe(false);
  });

  it('guides a new user when there are no scenes', async () => {
    const { wrapper } = await open('/scenes', { [FEED]: buildScenesFeed([]) });
    const text = wrapper.get(byTestId('scenes-empty-state')).text();
    expect(text).toContain('No catalog scenes are available yet');
    expect(text).toContain('Catalog browsing does not depend on local indexing');
    expect(text).toContain('Open indexing');
  });

  it('offers to clear the filters when nothing matches', async () => {
    const { wrapper, url } = await open('/scenes?sort=TITLE', { [FEED]: buildScenesFeed([]) });
    const state = wrapper.get(byTestId('scenes-empty-state'));
    expect(state.text()).toContain('No scenes match the current filters');
    await state.get('button').trigger('click');
    await flushPromises();
    expect(url()).toBe('/scenes');
  });

  it('points to the integrations when the catalog fails', async () => {
    const { wrapper } = await open('/scenes', {
      [FEED]: buildScenesFeed([]),
      [HEALTH]: buildRuntimeHealth('CATALOG'),
    });
    const alert = wrapper.get(byTestId('scenes-readiness-alert'));
    expect(alert.text()).toContain('Catalog discovery needs attention');
    expect(alert.get('a').attributes('href')).toBe('/settings/integrations');
    expect(wrapper.get(byTestId('scenes-empty-state')).text()).toContain('needs repair');
  });

  describe('loading', () => {
    /** Answers with a scene per page, and with `failure` for the page it names. */
    const pages = (failure: { page?: number } = {}) => ({
      [FEED]: ({ params }: { params: Record<string, string> }) => {
        const page = Number(params.page);
        return page === failure.page
          ? reply(502, { message: 'Catalog provider is unavailable.' })
          : buildScenesFeed([buildScene({ id: `scene-${page}` })], {
              page,
              total: 3,
              hasMore: page < 3,
            });
      },
    });
    const loadedPages = (requests: Record<string, string>[]) => requests.map(({ page }) => page);

    it('loads more scenes while the end is near', async () => {
      const { wrapper, requests } = await open('/scenes', pages());
      expect(loadedPages(requests())).toEqual(['1']);
      setNearEnd(true);
      await flushPromises();
      expect(loadedPages(requests())).toEqual(['1', '2', '3']);
      expect(wrapper.findAll('.grid > *')).toHaveLength(3);
      setNearEnd(true);
      await flushPromises();
      expect(requests()).toHaveLength(3);
    });

    it('shows a scene once when it moves to the next page', async () => {
      const { wrapper } = await open('/scenes', {
        [FEED]: ({ params }: { params: Record<string, string> }) =>
          buildScenesFeed(
            params.page === '1' ? [buildScene()] : [buildScene(), buildScene({ id: 'scene-2' })],
            { page: Number(params.page), hasMore: params.page === '1' },
          ),
      });
      setNearEnd(true);
      await flushPromises();
      expect(wrapper.findAll('.grid > *')).toHaveLength(2);
    });

    it('waits for Retry after a failure', async () => {
      const failure: { page?: number } = { page: 2 };
      const { wrapper, requests } = await open('/scenes', pages(failure));
      setNearEnd(true);
      await flushPromises();
      setNearEnd(true);
      await flushPromises();
      expect(loadedPages(requests())).toEqual(['1', '2']);
      expect(wrapper.get('.load-more-error').text()).toContain('Catalog provider is unavailable.');
      expect(wrapper.findAll('.grid > *')).toHaveLength(1);

      failure.page = undefined;
      await wrapper.get('.load-more-error .retry-button').trigger('click');
      await flushPromises();
      expect(loadedPages(requests())).toEqual(['1', '2', '2', '3']);
      expect(wrapper.find('.load-more-error').exists()).toBe(false);
    });

    it('explains when the first page fails, and tries again', async () => {
      const failure: { page?: number } = { page: 1 };
      const { wrapper } = await open('/scenes', pages(failure));
      expect(wrapper.get('.app-page-message').text()).toBe('Catalog provider is unavailable.');
      expect(wrapper.find('.state').exists()).toBe(false);
      failure.page = undefined;
      await wrapper.get('.retry-button').trigger('click');
      await flushPromises();
      expect(wrapper.findAll('.grid > *')).toHaveLength(1);
    });

    it('drops scenes for filters that changed in the meantime', async () => {
      const pending: ((feed: unknown) => void)[] = [];
      const { wrapper } = await open('/scenes', {
        [FEED]: () => new Promise((resolve) => pending.push(resolve)),
      });
      await wrapper.get('.sort-direction-toggle').trigger('click');
      await flushPromises();
      expect(pending).toHaveLength(2);
      pending[0]!(buildScenesFeed([buildScene({ title: 'Outdated' })]));
      await flushPromises();
      expect(wrapper.text()).toContain('Loading scenes feed...');
      pending[1]!(buildScenesFeed([buildScene({ title: 'Current' })]));
      await flushPromises();
      expect(wrapper.findAll('.media-title').map((title) => title.text())).toEqual(['Current']);
    });
  });
});
