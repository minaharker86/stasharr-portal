import type { VueWrapper } from '@vue/test-utils';
import type { StudioFeedItem, StudioFeedResponse } from '../../core/api/discover.types';
import { reply } from '../../testing/api';
import { buildAutoRequest, buildScenesFeed, buildStudioDetails } from '../../testing/fixtures';
import { openPage, settle } from '../../testing/open-page';
import { reportResize } from '../../testing/resize-observer';

const FEED = 'GET /api/studios';
const STORAGE_KEY = 'sp-studios-display';
const HIDE_EMPTY_KEY = 'sp-studios-hide-empty';
const TOTAL = 60;

const buildStudio = (index: number): StudioFeedItem => ({
  id: `studio-${index}`,
  name: `Studio ${index}`,
  isFavorite: false,
  imageUrl: null,
  parentStudio: index === 1 ? { id: 'parent', name: 'Parent Co' } : null,
  childStudios: [],
  sceneCount: 1000 + index,
  autoRequest: index === 2,
});

function buildPage({ params }: { params: Record<string, string> }): StudioFeedResponse {
  const page = Number(params.page);
  const perPage = Number(params.perPage);
  const start = (page - 1) * perPage;
  const count = Math.max(0, Math.min(perPage, TOTAL - start));
  return {
    total: TOTAL,
    page,
    perPage,
    hasMore: page * perPage < TOTAL,
    sceneCountsReady: true,
    items: Array.from({ length: count }, (_, i) => buildStudio(start + i + 1)),
  };
}

let width = 940;

async function open(path = '/studios', routes: Record<string, unknown> = {}) {
  const page = await openPage(path, { [FEED]: buildPage, ...routes });
  return {
    ...page,
    /** The page and the size of every request for studios. */
    requests: () =>
      page.api.callsTo(FEED).map(({ params }) => [Number(params.page), Number(params.perPage)]),
  };
}

async function click(wrapper: VueWrapper, selector: string): Promise<void> {
  await wrapper.get(selector).trigger('click');
  await settle();
}

async function chooseDisplay(wrapper: VueWrapper, label: string): Promise<void> {
  const buttons = wrapper.findAll('.display-toggle .p-togglebutton');
  await buttons.find((button) => button.text() === label)!.trigger('click');
  await settle();
}

const firstName = (wrapper: VueWrapper) => wrapper.get('.studio-name').text();

describe('studios page', () => {
  beforeEach(() => {
    // Fits four cards of 220 pixels with 12 pixels between them.
    width = 940;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => width);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([null, 'carousel'])('scrolls when the stored display is %s', async (stored) => {
    if (stored) {
      window.localStorage.setItem(STORAGE_KEY, stored);
    }
    const { wrapper, requests } = await open();
    expect(requests()).toEqual([[1, 24]]);
    expect(wrapper.get('.state').text()).toBe('Total studios: 60');
    expect(wrapper.find('.p-paginator').exists()).toBe(false);
  });

  it('switches to a grid with three rows and remembers it', async () => {
    const { wrapper, requests } = await open();
    await chooseDisplay(wrapper, 'Grid');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('grid');
    expect(requests()).toEqual([
      [1, 24],
      [1, 12],
    ]);
    expect(wrapper.findAll('.studio-card')).toHaveLength(12);
    expect(wrapper.get('.p-paginator').text()).toContain('1–12 of 60');
  });

  it('replaces the studios and updates the address on another page', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const { wrapper, router, requests, url } = await open();
    await click(wrapper, '.p-paginator-next');
    expect(requests()).toEqual([
      [1, 12],
      [2, 12],
    ]);
    expect(firstName(wrapper)).toBe('Studio 13');
    expect(url()).toBe('/studios?page=2');
    router.back();
    await settle();
    expect(firstName(wrapper)).toBe('Studio 1');
  });

  it('starts at the first page after a change of the display, with one request', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const { wrapper, requests, url } = await open('/studios?page=3');
    await chooseDisplay(wrapper, 'Table');
    expect(requests()).toEqual([
      [3, 12],
      [1, 25],
    ]);
    expect(url()).toBe('/studios');
  });

  it('keeps the page while the next one loads and ignores outdated studios', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const pending: (() => void)[] = [];
    let slow = false;
    const { wrapper } = await open('/studios', {
      [FEED]: (call: { params: Record<string, string> }) =>
        slow
          ? new Promise((resolve) => pending.push(() => resolve(buildPage(call))))
          : buildPage(call),
    });
    slow = true;
    await click(wrapper, '.p-paginator-next');
    expect(firstName(wrapper)).toBe('Studio 1');
    expect(wrapper.get('.studio-grid').classes()).toContain('is-loading');
    await click(wrapper, '.p-paginator-next');
    pending[1]!();
    await settle();
    pending[0]!();
    await settle();
    expect(firstName(wrapper)).toBe('Studio 25');
  });

  it('returns to the first page when the order changes', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const { wrapper, api, requests, url } = await open('/studios?page=2');
    expect(requests()).toEqual([[2, 25]]);
    expect(wrapper.get('th[aria-sort]').attributes('aria-sort')).toBe('ascending');
    await click(wrapper, '.sort-button');
    expect(requests().slice(1)).toEqual([[1, 25]]);
    expect(api.callsTo(FEED).at(-1)!.params).toMatchObject({ sort: 'NAME', direction: 'DESC' });
    expect(url()).toBe('/studios?dir=DESC');
    expect(wrapper.get('th[aria-sort]').attributes('aria-sort')).toBe('descending');
  });

  it('shows the last page when the requested one is past the end', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const { wrapper, requests, url } = await open('/studios?page=9');
    expect(requests()).toEqual([
      [9, 25],
      [3, 25],
    ]);
    expect(url()).toBe('/studios?page=3');
    expect(wrapper.findAll('.studio-table tbody tr')).toHaveLength(10);
  });

  it('stays at the same studio when the grid gets another width', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const { requests, url } = await open('/studios?page=3');
    // Two columns, so 6 studios a page. The first one was number 25.
    width = 460;
    reportResize();
    await settle();
    reportResize();
    await settle();
    expect(requests()).toEqual([
      [3, 12],
      [5, 6],
    ]);
    expect(url()).toBe('/studios?page=5');
  });

  it('shows the parent, the links and the favorites in the table', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const { wrapper, api } = await open('/studios', {
      'POST /api/scenes/studios/studio-1/favorite': { favorited: true, alreadyFavorited: false },
    });
    const row = wrapper.get('.studio-table tbody tr');
    expect(row.text()).toContain('Parent Co');
    expect(row.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/studio/studio-1',
      '/studio/parent',
      '/studio/studio-1',
    ]);
    await click(wrapper, '.studio-table tbody button');
    expect(api.callsTo('POST /api/scenes/studios/studio-1/favorite')[0]!.body).toEqual({
      favorite: true,
    });
    expect(row.find('.pi-star-fill').exists()).toBe(true);
  });

  it('opens the parent studio in the dialog', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const { wrapper, requests, url } = await open('/studios', {
      'GET /api/studios/parent': buildStudioDetails({ id: 'parent', name: 'Parent Co' }),
      'GET /api/scenes': buildScenesFeed([]),
    });
    await click(wrapper, '.table-link');
    expect(url()).toBe('/studios?studio=parent');
    expect(document.querySelector('.studio-dialog')!.textContent).toContain('Parent Co');
    expect(requests()).toHaveLength(1);
  });

  it('hides empty studios until someone turns that off, and remembers it', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const { wrapper, api, requests, url } = await open('/studios?page=2');
    expect(wrapper.get('td.number-column').text()).toBe((1026).toLocaleString());
    expect(String(api.callsTo(FEED)[0]!.params.hideEmpty)).toBe('true');
    expect(wrapper.find('.counts-pending').exists()).toBe(false);
    await wrapper.get('#studios-hide-empty').setValue(false);
    await settle();
    expect(window.localStorage.getItem(HIDE_EMPTY_KEY)).toBe('false');
    expect(url()).toBe('/studios');
    expect(requests()).toEqual([
      [2, 25],
      [1, 25],
    ]);
    expect(api.callsTo(FEED).at(-1)!.params).not.toHaveProperty('hideEmpty', 'true');
  });

  it('shows empty studios when that was chosen before', async () => {
    window.localStorage.setItem(HIDE_EMPTY_KEY, 'false');
    const { wrapper, api } = await open();
    expect(wrapper.get<HTMLInputElement>('#studios-hide-empty').element.checked).toBe(false);
    expect(api.callsTo(FEED)[0]!.params).not.toHaveProperty('hideEmpty', 'true');
  });

  it('offers to show an empty studio that the filters would find', async () => {
    const { wrapper } = await open('/studios?q=quiet', {
      [FEED]: (call: { params: Record<string, string> }) => {
        const page = buildPage(call);
        const hidden = String(call.params.hideEmpty) === 'true';
        const items = hidden ? [] : [{ ...buildStudio(1), name: 'Quiet', sceneCount: 0 }];
        return { ...page, items, total: items.length, hasMore: false };
      },
    });
    expect(wrapper.text()).toContain('Studios without scenes are hidden.');
    await click(wrapper, '.show-empty');
    expect(firstName(wrapper)).toBe('Quiet');
    expect(wrapper.find('.show-empty').exists()).toBe(false);
  });

  it('explains why empty studios are still there before the counts are ready', async () => {
    const { wrapper, api } = await open('/studios', {
      [FEED]: (call: { params: Record<string, string> }) => {
        const page = buildPage(call);
        const items = page.items.map((item) => ({ ...item, sceneCount: null }));
        return { ...page, items, sceneCountsReady: false };
      },
    });
    expect(String(api.callsTo(FEED)[0]!.params.hideEmpty)).toBe('true');
    expect(wrapper.find('.show-empty').exists()).toBe(false);
    expect(wrapper.get('.counts-pending').text()).toContain('still being collected');
    expect(wrapper.get('.studio-card').text()).not.toContain('Scenes:');
  });

  it.each([
    ['table', '.studio-table tbody tr', '.auto-request-icon'],
    ['grid', '.studio-card', '.auto-request-badge'],
  ])('marks studios with automatic requests in the %s', async (mode, item, icon) => {
    window.localStorage.setItem(STORAGE_KEY, mode);
    const { wrapper } = await open();
    const marked = wrapper.findAll(item).map((element) => element.find(icon).exists());
    expect(marked.slice(0, 3)).toEqual([false, true, false]);
    expect(wrapper.get(icon).attributes('aria-label')).toBe(
      'New releases are requested automatically',
    );
  });

  it('filters by automatic requests from the first page', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const { wrapper, api, url } = await open('/studios?page=2');
    expect(api.callsTo(FEED)[0]!.params).not.toHaveProperty('autoRequestOnly', 'true');
    await wrapper.get('#studios-auto-request').setValue(true);
    await settle();
    expect(url()).toBe('/studios?auto=1');
    expect(String(api.callsTo(FEED).at(-1)!.params.autoRequestOnly)).toBe('true');
    await wrapper.get('#studios-auto-request').setValue(false);
    await settle();
    expect(url()).toBe('/studios');
  });

  it('explains why automatic requests cannot be found before the index is ready', async () => {
    const { wrapper } = await open('/studios?auto=1', {
      [FEED]: {
        ...buildPage({ params: { page: '1', perPage: '0' } }),
        total: 0,
        hasMore: false,
        sceneCountsReady: false,
      },
    });
    expect(wrapper.findAll('.counts-pending')).toHaveLength(1);
    expect(wrapper.get('.counts-pending').text()).toContain('cannot be found yet');
  });

  it('updates the icon after a change in the dialog', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const { wrapper, requests } = await open('/studios?studio=studio-1', {
      'GET /api/studios/studio-1': buildStudioDetails(),
      'GET /api/scenes': buildScenesFeed([]),
      'GET /api/studios/studio-1/auto-request': buildAutoRequest(),
      'PUT /api/studios/studio-1/auto-request': ({ body }: { body: object }) =>
        buildAutoRequest(body),
    });
    const card = () => wrapper.get('.studio-card');
    expect(card().find('.auto-request-badge').exists()).toBe(false);
    document.querySelector<HTMLElement>('#auto-request-studio-1')!.click();
    await settle();
    expect(card().find('.auto-request-badge').exists()).toBe(true);
    expect(requests()).toHaveLength(1);
  });

  it('tries the same page again after a failure', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    let failing = false;
    const { wrapper, requests } = await open('/studios', {
      [FEED]: (call: { params: Record<string, string> }) =>
        failing ? reply(500) : buildPage(call),
    });
    failing = true;
    await click(wrapper, '.p-paginator-next');
    expect(wrapper.text()).toContain('Failed to load studios feed from the API.');
    failing = false;
    await click(wrapper, '.retry-button');
    expect(requests().at(-1)).toEqual([2, 12]);
    expect(firstName(wrapper)).toBe('Studio 13');
  });

  it('opens a studio without loading the list again, and shares its favorites', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const { wrapper, requests, url } = await open('/studios?page=2', {
      'GET /api/studios/studio-13': buildStudioDetails({ id: 'studio-13', name: 'Studio 13' }),
      'GET /api/scenes': buildScenesFeed([]),
      'POST /api/scenes/studios/studio-13/favorite': { favorited: true, alreadyFavorited: false },
    });
    await click(wrapper, '.studio-link-stretch');
    expect(url()).toBe('/studios?page=2&studio=studio-13');

    document.querySelector<HTMLElement>('.studio-dialog .favorite-indicator')!.click();
    await settle();
    expect(wrapper.get('.studio-card').find('.pi-star-fill').exists()).toBe(true);

    document.querySelector<HTMLElement>('.studio-dialog [aria-label="Close studio"]')!.click();
    await settle();
    expect(url()).toBe('/studios?page=2');
    expect(requests()).toHaveLength(1);
  });
});
