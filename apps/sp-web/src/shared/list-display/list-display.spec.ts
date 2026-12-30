import type { VueWrapper } from '@vue/test-utils';
import type { PerformerFeedItem } from '../../core/api/discover.types';
import { buildScene, buildScenesFeed } from '../../testing/fixtures';
import { openPage, settle } from '../../testing/open-page';

const TOTAL = 60;
type Call = { params: Record<string, string> };

const buildPerformer = (index: number): PerformerFeedItem => ({
  id: `p${index}`,
  name: `Performer ${index}`,
  gender: 'FEMALE',
  sceneCount: 1000 + index,
  isFavorite: false,
  imageUrl: null,
  cardImageUrl: null,
});

function buildPage<T>({ params }: Call, build: (index: number) => T) {
  const page = Number(params.page);
  const perPage = Number(params.perPage);
  const start = (page - 1) * perPage;
  const count = Math.max(0, Math.min(perPage, TOTAL - start));
  return {
    total: TOTAL,
    page,
    perPage,
    hasMore: page * perPage < TOTAL,
    items: Array.from({ length: count }, (_, i) => build(start + i + 1)),
  };
}

const PERFORMERS = 'GET /api/performers';
const SCENES = 'GET /api/scenes';

async function open(path: string, routes: Record<string, unknown> = {}) {
  const feed = path.startsWith('/scenes') ? SCENES : PERFORMERS;
  const page = await openPage(path, {
    [PERFORMERS]: (call: Call) => buildPage(call, buildPerformer),
    [SCENES]: (call: Call) =>
      buildPage(call, (index) => buildScene({ id: `s${index}`, title: `Scene ${index}` })),
    ...routes,
  });
  return {
    ...page,
    /** The page and the size of every request for the list. */
    requests: () =>
      page.api.callsTo(feed).map(({ params }) => [Number(params.page), Number(params.perPage)]),
    lastParams: () => page.api.callsTo(feed).at(-1)!.params,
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

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(940);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe.each([
  // As many columns as fit in 940 pixels, times three rows.
  { list: 'performers', perPage: 15, card: '.performer-card', other: 'sp-scenes-display' },
  { list: 'scenes', perPage: 9, card: '.scene-card', other: 'sp-performers-display' },
])('displays of the $list page', ({ list, perPage, card, other }) => {
  it('switches between the displays, and remembers the choice for this page only', async () => {
    const { wrapper, requests, url } = await open(`/${list}`);
    expect(wrapper.find('.p-paginator').exists()).toBe(false);
    await chooseDisplay(wrapper, 'Grid');
    expect(wrapper.findAll(card)).toHaveLength(perPage);
    expect(wrapper.get('.p-paginator').text()).toContain(`1–${perPage} of 60`);

    await click(wrapper, '.p-paginator-next');
    expect(url()).toBe(`/${list}?page=2`);
    await chooseDisplay(wrapper, 'Table');
    expect(wrapper.findAll('.list-table tbody tr')).toHaveLength(25);
    expect(url()).toBe(`/${list}`);
    expect(requests()).toEqual([
      [1, 24],
      [1, perPage],
      [2, perPage],
      [1, 25],
    ]);
    expect(window.localStorage.getItem(`sp-${list}-display`)).toBe('table');
    expect(window.localStorage.getItem(other)).toBeNull();
  });

  it('opens the page in the address, and starts over with another order', async () => {
    window.localStorage.setItem(`sp-${list}-display`, 'table');
    const { wrapper, requests, url } = await open(`/${list}?page=3`);
    expect(requests()).toEqual([[3, 25]]);
    await click(wrapper, '.sort-direction-toggle');
    expect(url()).not.toContain('page');
    expect(requests().slice(1)).toEqual([[1, 25]]);
  });
});

describe('table of performers', () => {
  beforeEach(() => window.localStorage.setItem('sp-performers-display', 'table'));

  it('shows the performers and sorts by a column', async () => {
    const { wrapper, lastParams } = await open('/performers');
    const row = wrapper.get('.list-table tbody tr');
    expect(row.findAll('td').map((cell) => cell.text())).toEqual([
      'P',
      'Performer 1',
      'Female',
      (1001).toLocaleString(),
      '',
    ]);
    const headers = () => wrapper.findAll('th[aria-sort]').map((th) => th.attributes('aria-sort'));
    expect(headers()).toEqual(['ascending', 'none']);
    await click(wrapper, '.number-column .sort-button');
    await click(wrapper, '.number-column .sort-button');
    expect(lastParams()).toMatchObject({ sort: 'SCENE_COUNT', direction: 'DESC' });
    expect(headers()).toEqual(['none', 'descending']);
  });

  it('loads the same page again after removing a favorite from the favorites', async () => {
    const { wrapper, requests } = await open('/performers?fav=1&page=2', {
      [PERFORMERS]: (call: Call) =>
        buildPage(call, (index) => ({ ...buildPerformer(index), isFavorite: true })),
      'POST /api/performers/p26/favorite': { favorited: false, alreadyFavorited: false },
    });
    await click(wrapper, '.list-table tbody button');
    expect(requests()).toEqual([
      [2, 25],
      [2, 25],
    ]);
  });
});

describe('table of scenes', () => {
  beforeEach(() => window.localStorage.setItem('sp-scenes-display', 'table'));

  it('links the scene and its studio, and sorts by a column', async () => {
    const { wrapper, url } = await open('/scenes');
    const row = wrapper.get('.list-table tbody tr');
    expect(row.text()).toContain('2026-03-28');
    expect(row.text()).toContain('Not Requested');
    expect(row.get('.table-name').attributes('href')).toBe('/scene/s1?returnTo=/scenes');
    expect(row.get('.table-link').attributes('href')).toBe('/studio/studio-1');
    await click(wrapper, '.sort-button');
    expect(url()).toBe('/scenes?sort=TITLE');
  });

  it('only offers to request a scene that can be requested', async () => {
    const { wrapper } = await open('/scenes', {
      [SCENES]: buildScenesFeed([
        buildScene({ id: 'a', status: { state: 'AVAILABLE' } }),
        buildScene({ id: 'b', title: 'Wanted' }),
      ]),
      'GET /api/requests/b/options': {},
    });
    expect(wrapper.findAll('.row-select')).toHaveLength(1);
    expect(wrapper.findAll('.request-cta')).toHaveLength(1);
    await click(wrapper, '.request-cta');
    expect(document.querySelector('.request-dialog')!.textContent).toContain('Wanted');
  });

  it('keeps the selection to the page that is shown', async () => {
    const { wrapper } = await open('/scenes');
    await wrapper.get('[aria-label="Select Scene 1"]').setValue(true);
    await wrapper.get('[aria-label="Select Scene 2"]').setValue(true);
    expect(wrapper.get('.selection-count').text()).toBe('2 scenes selected');
    await click(wrapper, '.p-paginator-next');
    expect(wrapper.get('.selection-count').text()).toBe('');
    await click(wrapper, '.p-paginator-prev');
    expect(wrapper.get<HTMLInputElement>('[aria-label="Select Scene 1"]').element.checked).toBe(
      false,
    );
  });
});
