import Select from 'primevue/select';
import type { PerformerFeedItem, PerformerFeedResponse } from '../../core/api/discover.types';
import { reply } from '../../testing/api';
import { setNearEnd } from '../../testing/intersection-observer';
import { field, openPage, settle, toasts } from '../../testing/open-page';

const FEED = 'GET /api/performers';
const FAVORITE = 'POST /api/performers/performer-1/favorite';
const DEFAULT_PARAMS = { page: '1', perPage: '24', sort: 'NAME', direction: 'ASC' };

const buildPerformer = (
  index = 1,
  overrides: Partial<PerformerFeedItem> = {},
): PerformerFeedItem => ({
  id: `performer-${index}`,
  name: `Performer ${index}`,
  gender: 'NON_BINARY',
  sceneCount: 3,
  isFavorite: false,
  imageUrl: null,
  cardImageUrl: null,
  ...overrides,
});

const buildFeed = (
  items = [buildPerformer()],
  overrides: Partial<PerformerFeedResponse> = {},
): PerformerFeedResponse => ({
  total: items.length,
  page: 1,
  perPage: 24,
  hasMore: false,
  items,
  ...overrides,
});

async function open(path = '/performers', routes: Record<string, unknown> = {}) {
  const page = await openPage(path, { [FEED]: buildFeed(), ...routes });
  return { ...page, requests: () => page.api.callsTo(FEED).map((call) => call.params) };
}

describe('performers page', () => {
  it('starts with all performers by name', async () => {
    const { wrapper, requests } = await open();
    expect(requests()).toEqual([DEFAULT_PARAMS]);
    expect(wrapper.get('.state').text()).toBe('Total performers: 1');
    expect(wrapper.get('.performer-gender').text()).toBe('Non Binary');
    expect(wrapper.get('.performer-image.placeholder').text()).toBe('P');
  });

  it('reads the filters from the address and links back to them', async () => {
    const { wrapper, requests, url } = await open(
      '/performers?q=ann&gender=FEMALE&sort=DEBUT&dir=DESC&fav=1',
    );
    expect(requests()).toEqual([
      {
        page: '1',
        perPage: '24',
        name: 'ann',
        gender: 'FEMALE',
        sort: 'DEBUT',
        direction: 'DESC',
        favoritesOnly: 'true',
      },
    ]);
    const link = new URL(
      wrapper.get('.performer-link-stretch').attributes('href')!,
      'http://localhost',
    );
    expect(link.pathname).toBe('/performer/performer-1');
    expect(link.searchParams.get('returnTo')).toBe(url());
  });

  it('ignores unknown values', async () => {
    const { requests } = await open('/performers?gender=X&sort=X&dir=X&fav=X');
    expect(requests()).toEqual([DEFAULT_PARAMS]);
  });

  it('keeps every choice in the address', async () => {
    const { wrapper, router, requests, url } = await open('/performers?other=1');
    await wrapper.get('.sort-direction-toggle').trigger('click');
    await settle();
    await wrapper.get('input[type="checkbox"]').setValue(true);
    await settle();
    field(wrapper, Select, 'performers-gender-label').vm.$emit('update:modelValue', 'MALE');
    await settle();
    expect(url()).toBe('/performers?other=1&dir=DESC&fav=1&gender=MALE');
    expect(requests()).toHaveLength(4);

    field(wrapper, Select, 'performers-gender-label').vm.$emit('update:modelValue', 'NONE');
    await settle();
    expect(url()).toBe('/performers?other=1&dir=DESC&fav=1');

    await router.push('/performers?other=1');
    await settle();
    expect(requests().at(-1)).toEqual(DEFAULT_PARAMS);
  });

  it('searches by name after a pause in typing', async () => {
    const { wrapper, requests, url } = await open();
    vi.useFakeTimers();
    for (const name of ['a', 'an', ' ann ']) {
      await wrapper.get('.name-input').setValue(name);
    }
    await vi.advanceTimersByTimeAsync(300);
    expect(requests().slice(1)).toEqual([{ ...DEFAULT_PARAMS, name: 'ann' }]);
    expect(url()).toBe('/performers?q=ann');
  });

  it('loads more performers while the end is near', async () => {
    const { wrapper } = await open('/performers', {
      [FEED]: ({ params }: { params: Record<string, string> }) =>
        params.page === '1'
          ? buildFeed([buildPerformer(1)], { hasMore: true, total: 2 })
          : buildFeed([buildPerformer(2)], { page: 2, total: 2 }),
    });
    setNearEnd(true);
    await settle();
    expect(wrapper.findAll('.performer-name').map((name) => name.text())).toEqual([
      'Performer 1',
      'Performer 2',
    ]);
  });

  it('marks a favorite once and stays on the page', async () => {
    let answer: (result: unknown) => void = () => {};
    const { wrapper, api, url } = await open('/performers', {
      [FAVORITE]: () => new Promise((resolve) => (answer = resolve)),
    });
    const star = wrapper.get('.favorite-star');
    await star.trigger('click');
    await star.trigger('click');
    expect(star.attributes('disabled')).toBeDefined();
    expect(api.callsTo(FAVORITE).map((call) => call.body)).toEqual([{ favorite: true }]);

    answer({ favorited: true, alreadyFavorited: false });
    await settle();
    expect(star.attributes('disabled')).toBeUndefined();
    expect(star.attributes('aria-label')).toBe('Unfavorite performer Performer 1');
    expect(toasts()).toEqual(['Performer favorited']);
    expect(url()).toBe('/performers');
  });

  it('says when a performer was already a favorite', async () => {
    const { wrapper } = await open('/performers', {
      [FAVORITE]: { favorited: true, alreadyFavorited: true },
    });
    await wrapper.get('.favorite-star').trigger('click');
    await settle();
    expect(toasts()).toEqual(['Performer already favorited']);
  });

  it('explains a failed favorite and leaves the star unchanged', async () => {
    const { wrapper } = await open('/performers', {
      [FAVORITE]: reply(502, { message: 'Catalog provider is unavailable.' }),
    });
    await wrapper.get('.favorite-star').trigger('click');
    await settle();
    expect(toasts()).toEqual(['Failed to favorite performer']);
    expect(document.querySelector('.p-toast-detail')?.textContent).toBe(
      'Catalog provider is unavailable.',
    );
    expect(wrapper.get('.favorite-star').classes()).not.toContain('is-favorite');
  });

  it('loads again after removing a favorite from the list of favorites', async () => {
    let feed = buildFeed([buildPerformer(1, { isFavorite: true })]);
    const { wrapper, requests } = await open('/performers?fav=1', {
      [FEED]: () => feed,
      [FAVORITE]: { favorited: false, alreadyFavorited: false },
    });
    feed = buildFeed([]);
    await wrapper.get('.favorite-star').trigger('click');
    await settle();
    expect(requests()).toHaveLength(2);
    expect(wrapper.text()).toContain('No performers are available for the current filters.');
  });
});
