import MultiSelect from 'primevue/multiselect';
import type { PerformerDetails } from '../../core/api/discover.types';
import { reply } from '../../testing/api';
import { buildScene, buildScenesFeed } from '../../testing/fixtures';
import { field, openPage, settle, toasts } from '../../testing/open-page';

const DETAILS = 'GET /api/performers/performer-1';
const SCENES = 'GET /api/performers/performer-1/scenes';
const FAVORITE = 'POST /api/performers/performer-1/favorite';
const DEFAULT_PARAMS = { page: '1', perPage: '24', sort: 'DATE', direction: 'DESC' };

const buildPerformer = (overrides: Partial<PerformerDetails> = {}): PerformerDetails => ({
  id: 'performer-1',
  name: 'Performer One',
  disambiguation: null,
  aliases: [],
  gender: 'NON_BINARY',
  birthDate: null,
  deathDate: null,
  age: 0,
  ethnicity: null,
  country: '',
  eyeColor: null,
  hairColor: null,
  height: null,
  cupSize: null,
  bandSize: null,
  waistSize: null,
  hipSize: null,
  breastType: null,
  careerStartYear: null,
  careerEndYear: null,
  deleted: false,
  mergedIds: [],
  mergedIntoId: null,
  isFavorite: false,
  createdAt: null,
  updatedAt: null,
  imageUrl: null,
  images: [],
  ...overrides,
});

async function open(path = '/performer/performer-1', routes: Record<string, unknown> = {}) {
  const page = await openPage(path, {
    [DETAILS]: buildPerformer(),
    [SCENES]: buildScenesFeed(),
    ...routes,
  });
  return { ...page, requests: () => page.api.callsTo(SCENES).map((call) => call.params) };
}

describe('performer page', () => {
  it('shows the known facts and the scenes', async () => {
    const { wrapper, requests } = await open('/performer/performer-1', {
      [DETAILS]: buildPerformer({
        disambiguation: 'The other one',
        aliases: ['A', 'B'],
        mergedIds: ['x', 'y'],
        deleted: true,
      }),
    });
    expect(wrapper.get('h1').text()).toBe('Performer One');
    expect(wrapper.get('.subheading').text()).toBe('The other one');
    expect(wrapper.get('.aliases').text()).toBe('Also known as: A, B');
    expect(wrapper.findAll('.meta-chip').map((chip) => chip.text())).toEqual([
      'Marked Deleted',
      'Merged IDs: x, y',
    ]);
    expect(wrapper.findAll('.metadata-item').map((item) => item.text())).toEqual([
      'GenderNon Binary',
      'Age0',
    ]);
    expect(requests()).toEqual([DEFAULT_PARAMS]);
    expect(wrapper.get('.grid .media-link-stretch').attributes('href')).toBe(
      '/scene/scene-1?returnTo=/performer/performer-1',
    );
  });

  it('offers to request several scenes', async () => {
    const { wrapper } = await open();
    await wrapper.get('.scene-select input').setValue(true);
    expect(wrapper.get('.selection-count').text()).toBe('1 scene selected');
    expect(wrapper.find('.selection-request').exists()).toBe(true);
  });

  it('shows the pictures one after another', async () => {
    const images = ['a', 'b'].map((id) => ({
      id,
      url: `http://cdn.local/${id}.jpg`,
      width: null,
      height: null,
    }));
    const { wrapper } = await open('/performer/performer-1', {
      [DETAILS]: buildPerformer({ images }),
    });
    const shown = () => wrapper.get('.carousel-main img').attributes('src');
    const [previous, next] = wrapper.findAll('.carousel-controls button');
    expect(shown()).toBe('http://cdn.local/a.jpg');
    await previous!.trigger('click');
    expect(shown()).toBe('http://cdn.local/b.jpg');
    await next!.trigger('click');
    expect(shown()).toBe('http://cdn.local/a.jpg');
    await wrapper.findAll('.thumb')[1]!.trigger('click');
    expect(shown()).toBe('http://cdn.local/b.jpg');
  });

  it('keeps the filters and their names in the address', async () => {
    const { wrapper, requests, url } = await open(
      '/performer/performer-1?tags=t1&tagNames=Tag&studios=s1&studioNames=Studio&favStudios=1&sort=TITLE',
    );
    expect(requests()).toEqual([
      {
        ...DEFAULT_PARAMS,
        sort: 'TITLE',
        tagIds: 't1',
        studioIds: 's1',
        onlyFavoriteStudios: 'true',
      },
    ]);
    expect(wrapper.findAll('.p-chip').map((chip) => chip.text())).toEqual(['Studio', 'Tag']);
    field(wrapper, MultiSelect, 'performer-studios-label').vm.$emit('update:modelValue', []);
    await settle();
    await wrapper.get('input[type="checkbox"]').setValue(false);
    await settle();
    expect(url()).toBe('/performer/performer-1?tags=t1&tagNames=Tag&sort=TITLE');
    expect(requests().at(-1)).toEqual({ ...DEFAULT_PARAMS, sort: 'TITLE', tagIds: 't1' });
  });

  it.each([
    ['/scenes?sort=TITLE', 'Back to Scenes', '/scenes?sort=TITLE'],
    ['/performers?q=a', 'Back to Performers', '/performers?q=a'],
    ['/scene/1', 'Back to Scene', '/scene/1'],
    ['//evil.example', 'Back to Performers', '/performers'],
    ['/\\evil.example', 'Back to Performers', '/performers'],
    ['https://evil.example', 'Back to Performers', '/performers'],
    ['/unknown', 'Back to Performers', '/performers'],
  ])('goes back to %s', async (returnTo, label, href) => {
    const { wrapper } = await open(
      `/performer/performer-1?returnTo=${encodeURIComponent(returnTo)}`,
    );
    expect(wrapper.get('.app-back-link').text()).toBe(label);
    expect(wrapper.get('.app-back-link').attributes('href')).toBe(href);
  });

  it('changes the favorite', async () => {
    const { wrapper, api } = await open('/performer/performer-1', {
      [FAVORITE]: { favorited: true, alreadyFavorited: false },
    });
    await wrapper.get('.favorite-indicator').trigger('click');
    await settle();
    expect(api.callsTo(FAVORITE)[0]!.body).toEqual({ favorite: true });
    expect(wrapper.get('.favorite-indicator').attributes('aria-label')).toBe(
      'Unfavorite performer',
    );
    expect(toasts()).toEqual(['Performer favorited']);
  });

  it('opens the request dialog', async () => {
    const { wrapper } = await open('/performer/performer-1', {
      [SCENES]: buildScenesFeed([buildScene({ title: 'Wanted' })]),
      'GET /api/requests/scene-1/options': reply(502),
    });
    await wrapper.get('.request-cta').trigger('click');
    await settle();
    expect(document.querySelector('.request-dialog')?.textContent).toContain('Wanted');
  });

  it('explains a failure and tries again', async () => {
    let failing = true;
    const { wrapper } = await open('/performer/performer-1', {
      [DETAILS]: () => (failing ? reply(500) : buildPerformer()),
    });
    expect(wrapper.get('.app-page-message').text()).toBe('Failed to load performer details.');
    failing = false;
    await wrapper.get('.retry-button').trigger('click');
    await settle();
    expect(wrapper.get('h1').text()).toBe('Performer One');
  });
});
