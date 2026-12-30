import MultiSelect from 'primevue/multiselect';
import Select from 'primevue/select';
import type { LibrarySceneItem, LibraryScenesFeedResponse } from '../../core/api/library.types';
import { reply } from '../../testing/api';
import { buildRuntimeHealth } from '../../testing/fixtures';
import { byTestId, field, openPage, settle } from '../../testing/open-page';

const FEED = 'GET /api/library/scenes';
const TAGS = 'GET /api/library/tags';
const HEALTH = 'POST /api/health/runtime/refresh';
const DEFAULT_PARAMS = {
  page: '1',
  perPage: '24',
  sort: 'RELEASE_DATE',
  direction: 'DESC',
  tagMode: 'OR',
};

const buildItem = (overrides: Partial<LibrarySceneItem> = {}): LibrarySceneItem => ({
  id: 'local-1',
  activeCatalogSceneId: 'scene-1',
  title: 'Local Scene',
  description: null,
  imageUrl: null,
  cardImageUrl: null,
  studioId: 'studio-1',
  studio: 'Studio One',
  studioImageUrl: null,
  performerNames: [],
  releaseDate: '2026-03-01',
  duration: null,
  localCreatedAt: null,
  type: 'SCENE',
  source: 'STASH',
  viewUrl: 'http://stash.local/scenes/1',
  ...overrides,
});

const buildFeed = (
  items: LibrarySceneItem[] = [buildItem()],
  overrides: Partial<LibraryScenesFeedResponse> = {},
): LibraryScenesFeedResponse => ({
  total: items.length,
  page: 1,
  perPage: 24,
  hasMore: false,
  latestSyncAt: '2026-03-20T12:00:00.000Z',
  items,
  ...overrides,
});

async function open(path = '/library', routes: Record<string, unknown> = {}) {
  const page = await openPage(path, { [FEED]: buildFeed(), ...routes });
  return { ...page, requests: () => page.api.callsTo(FEED).map((call) => call.params) };
}

describe('library page', () => {
  it('starts with the newest releases', async () => {
    const { wrapper, requests } = await open();
    expect(requests()).toEqual([DEFAULT_PARAMS]);
    expect(wrapper.get('.state').text()).toBe('1 local scene / Release newest');
    expect(wrapper.find(byTestId('library-active-filters')).exists()).toBe(false);
    expect(wrapper.get('.reset-filters-button').attributes('disabled')).toBeDefined();
  });

  it('links a scene to its page and to Stash', async () => {
    const { wrapper } = await open('/library', {
      [FEED]: buildFeed([
        buildItem(),
        buildItem({
          id: 'local-2',
          activeCatalogSceneId: null,
          viewUrl: 'http://stash.local/scenes/2',
        }),
      ]),
    });
    const cards = wrapper.findAll('.scene-card');
    expect(cards.map((card) => card.get('.media-link-stretch').attributes('href'))).toEqual([
      '/scene/scene-1?returnTo=/library',
      'http://stash.local/scenes/2',
    ]);
    expect(cards[0]!.get('.footer-link').attributes('href')).toBe('http://stash.local/scenes/1');
    expect(cards[0]!.get('.top-badge').text()).toBe('Local');
    expect(cards[0]!.html()).toContain('/library?studios=studio-1&amp;studioNames=Studio+One');
    expect(cards[1]!.find('.footer-link').exists()).toBe(false);
    expect(cards[1]!.get('.footer-pill').text()).toBe('Local only');
  });

  it('reads the filters from the address, and removes them one by one or together', async () => {
    const { wrapper, requests, url } = await open(
      '/library?query=beach&sort=TITLE&dir=ASC&mode=AND&tags=t1,t2&tagNames=One,Two' +
        '&studios=s1&studioNames=Studio&favoriteTagsOnly=true',
    );
    expect(requests()).toEqual([
      {
        page: '1',
        perPage: '24',
        query: 'beach',
        sort: 'TITLE',
        direction: 'ASC',
        tagMode: 'AND',
        tagIds: 't1,t2',
        studioIds: 's1',
        favoriteTagsOnly: 'true',
      },
    ]);
    expect(wrapper.get('.state').text()).toBe('1 match / Title A-Z');
    const chips = () => wrapper.findAll('.filter-chip');
    const labels = () => chips().map((chip) => chip.text());
    expect(labels()).toEqual([
      'Query: beach',
      'Studio: Studio',
      'Tag: One',
      'Tag: Two',
      'Favorite tags',
    ]);

    for (const index of [4, 2, 1, 0]) {
      await chips()[index]!.trigger('click');
      await settle();
    }
    expect(labels()).toEqual(['Tag: Two']);
    expect(url()).toBe('/library?sort=TITLE&dir=ASC&mode=AND&tags=t2&tagNames=Two');
    expect(wrapper.get<HTMLInputElement>('input[type="search"]').element.value).toBe('');

    await wrapper.get('.reset-filters-button').trigger('click');
    await settle();
    expect(url()).toBe('/library');
    expect(requests().at(-1)).toEqual(DEFAULT_PARAMS);
  });

  it('turns the favorite filters on and off', async () => {
    const { wrapper, requests, url } = await open();
    const toggle = wrapper.findAll('.filter-toggle')[0]!;
    expect(toggle.attributes('aria-pressed')).toBe('false');
    await toggle.trigger('click');
    await settle();
    expect(url()).toBe('/library?favoritePerformersOnly=1');
    expect(requests().at(-1)).toMatchObject({ favoritePerformersOnly: 'true' });
    expect(toggle.attributes('aria-pressed')).toBe('true');
    await toggle.trigger('click');
    await settle();
    expect(url()).toBe('/library');
  });

  it('searches the local tags and scenes', async () => {
    const { wrapper, api, requests, url } = await open('/library', {
      [TAGS]: [{ id: 't1', name: 'Tag One' }],
    });
    field(wrapper, Select, 'library-sort-label').vm.$emit('update:modelValue', 'CREATED_AT');
    await settle();
    expect(url()).toBe('/library?sort=CREATED_AT');
    expect(wrapper.get('.state').text()).toContain('Added newest');

    vi.useFakeTimers();
    const tags = field(wrapper, MultiSelect, 'library-tags-label');
    expect(tags.props('emptyMessage')).toBe('Type to search local tags.');
    tags.vm.$emit('filter', { value: 'tag' });
    await vi.advanceTimersByTimeAsync(300);
    expect(api.callsTo(TAGS).map((call) => call.params)).toEqual([{ query: 'tag' }]);
    expect(tags.props('options')).toEqual([{ id: 't1', name: 'Tag One' }]);

    await wrapper.get('input[type="search"]').setValue(' beach');
    await vi.advanceTimersByTimeAsync(300);
    expect(requests().at(-1)).toMatchObject({ query: 'beach' });
    expect(url()).toBe('/library?sort=CREATED_AT&query=beach');
  });

  it('tells how old the library is when Stash is down', async () => {
    const { wrapper } = await open('/library', { [HEALTH]: buildRuntimeHealth('STASH') });
    const alert = wrapper.get(byTestId('library-degraded-state'));
    expect(alert.text()).toContain('Currently showing projected library data synced through');
    expect(alert.text()).toContain('2026');
    expect(alert.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/settings/integrations',
      '/settings/indexing',
      '/acquisition',
    ]);
  });

  it('guides a new user when nothing is indexed yet', async () => {
    const { wrapper } = await open('/library', { [FEED]: buildFeed([], { latestSyncAt: null }) });
    const state = wrapper.get(byTestId('library-empty-state'));
    expect(state.text()).toContain('Open Indexing');
    expect(state.text()).not.toContain('Indexing has run');
  });

  it('says so when indexing has run but found nothing', async () => {
    const { wrapper } = await open('/library', { [FEED]: buildFeed([]) });
    expect(wrapper.get(byTestId('library-empty-state')).text()).toContain('Indexing has run');
  });

  it('offers to clear the filters when nothing matches', async () => {
    const { wrapper, url } = await open('/library?query=x', { [FEED]: buildFeed([]) });
    const state = wrapper.get(byTestId('library-empty-state'));
    expect(state.text()).toContain('Nothing matches the current library view');
    await state.get('button').trigger('click');
    await settle();
    expect(url()).toBe('/library');
  });

  it('explains a failure', async () => {
    const { wrapper } = await open('/library', { [FEED]: reply(500) });
    expect(wrapper.get('.app-page-message').text()).toBe(
      'Failed to load the local library feed from the API.',
    );
  });
});
