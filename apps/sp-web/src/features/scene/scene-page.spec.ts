import type { SceneDetails } from '../../core/api/discover.types';
import { useStudioFavoritesStore } from '../../shared/studio-dialog/studio-favorites.store';
import { reply } from '../../testing/api';
import { buildStudioDetails, buildScenesFeed } from '../../testing/fixtures';
import { openPage, settle, toasts } from '../../testing/open-page';

const DETAILS = 'GET /api/scenes/scene-1';

const build = (overrides: Partial<SceneDetails> = {}): SceneDetails => ({
  id: 'scene-1',
  title: 'Scene Title',
  description: 'Scene description',
  imageUrl: 'http://cdn.local/image.jpg',
  images: [],
  studioId: 'studio-1',
  studioIsFavorite: false,
  studio: 'Studio',
  studioImageUrl: 'http://cdn.local/studio.jpg',
  studioUrl: 'http://studio.local',
  releaseDate: '2026-03-01',
  duration: 605,
  tags: [],
  performers: [],
  sourceUrls: [],
  source: 'STASHDB',
  status: { state: 'NOT_REQUESTED' },
  stash: null,
  whisparr: null,
  ...overrides,
});

describe('scene page', () => {
  const open = (
    scene: Partial<SceneDetails> = {},
    routes: Record<string, unknown> = {},
    query = '',
  ) => openPage(`/scene/scene-1${query}`, { [DETAILS]: build(scene), ...routes });

  it('shows the scene and offers to request it', async () => {
    const { wrapper } = await open();
    expect(wrapper.get('h1').text()).toBe('Scene Title');
    expect(wrapper.get('.meta-row').text()).toBe('10:05');
    expect(wrapper.get('.lifecycle-grid').text()).toContain('come from StashDB');
    expect(wrapper.get('.request-button').text()).toBe('Request in Whisparr');
    expect(wrapper.get('.back-link').attributes('href')).toBe('/scenes');
  });

  it('sends failed scenes to Whisparr', async () => {
    const { wrapper } = await open({
      status: { state: 'FAILED' },
      whisparr: { exists: true, viewUrl: 'http://whisparr.local/movie/1' },
    });
    expect(wrapper.text()).toContain('Resolve or retry this download in Whisparr.');
    expect(wrapper.find('.request-button').exists()).toBe(false);
    expect(wrapper.get('a[href="http://whisparr.local/movie/1"]').text()).toBe('View in Whisparr');
  });

  it('opens the studio over the page and follows its favorite', async () => {
    const { api, wrapper, url } = await open(
      {},
      {
        'GET /api/studios/studio-1': buildStudioDetails(),
        'GET /api/scenes': buildScenesFeed(),
      },
    );
    await wrapper.get('a.studio-logo-overlay').trigger('click');
    await settle();
    expect(url()).toContain('studio=studio-1');
    useStudioFavoritesStore().report('studio-1', true);
    await settle();
    expect(api.callsTo(DETAILS)).toHaveLength(1);
    expect(wrapper.find('.studio-favorite-indicator .pi-star-fill').exists()).toBe(true);
  });

  it('links to the site of a studio without an id', async () => {
    const { wrapper } = await open({ studioId: null });
    expect(wrapper.get('a.studio-logo-overlay').attributes('href')).toBe('http://studio.local');
    expect(wrapper.find('.studio-favorite-indicator').exists()).toBe(false);
  });

  it('changes the favorites of the studio and the performers', async () => {
    const performer = { gender: 'FEMALE', isFavorite: false, imageUrl: null, cardImageUrl: null };
    const { api, wrapper } = await open(
      {
        performers: [
          { id: 'p1', name: 'First', ...performer },
          { id: 'p2', name: 'Second', ...performer },
        ],
      },
      {
        'POST /api/performers/p2/favorite': { favorited: true, alreadyFavorited: false },
        'POST /api/scenes/studios/studio-1/favorite': { favorited: true, alreadyFavorited: false },
      },
    );
    await wrapper.get('[aria-label="Favorite performer Second"]').trigger('click');
    await wrapper.get('[aria-label="Favorite studio Studio"]').trigger('click');
    await settle();
    expect(api.callsTo('POST /api/performers/p2/favorite')[0].body).toEqual({ favorite: true });
    expect(wrapper.findAll('.is-favorite')).toHaveLength(2);
    expect(wrapper.find('[aria-label="Favorite performer First"]').exists()).toBe(true);
    expect(toasts().sort()).toEqual(['Performer favorited', 'Studio favorited']);
  });

  it('links the tags and the copies in Stash', async () => {
    const copy = (id: string) => ({
      id,
      viewUrl: `http://stash.local/${id}`,
      width: null,
      height: null,
      label: `Copy ${id}`,
    });
    const { wrapper } = await open({
      tags: ['1', '2', '3', '4', '5'].map((id) => ({ id, name: `Tag ${id}`, description: null })),
      stash: { exists: true, hasMultipleCopies: true, copies: [copy('a'), copy('b')] },
    });
    expect(wrapper.findAll('.hero-tags a')).toHaveLength(4);
    expect(wrapper.findAll('.app-chip')).toHaveLength(5);
    expect(wrapper.get('.app-chip').attributes('href')).toBe('/scenes?tags=1&tagNames=Tag+1');
    expect(wrapper.get('a[href="http://stash.local/a"]').text()).toBe('View in Stash (Copy a)');
    wrapper
      .findAllComponents({ name: 'Select' })
      .find((select) => select.html().includes('scene-stash-copy-label'))!
      .vm.$emit('update:modelValue', 'b');
    await settle();
    expect(wrapper.find('a[href="http://stash.local/b"]').exists()).toBe(true);
  });

  it('shortens a long description', async () => {
    const { wrapper } = await open({ description: 'word '.repeat(100) });
    const text = () => wrapper.get('.overview-section p').text();
    expect(text()).toHaveLength(360);
    await wrapper.get('.description-toggle').trigger('click');
    expect(text()).toHaveLength(499);
  });

  it('keeps the page while it reloads after a request', async () => {
    const { api, wrapper } = await open();
    api.routes[DETAILS] = build({ status: { state: 'REQUESTED' } });
    wrapper.findComponent({ name: 'SceneRequestDialog' }).vm.$emit('submitted', 'scene-1');
    await wrapper.vm.$nextTick();
    expect(wrapper.find('h1').exists()).toBe(true);
    await settle();
    expect(wrapper.find('.request-button').exists()).toBe(false);
  });

  it('offers a retry and a way back', async () => {
    const { api, wrapper } = await open({}, { [DETAILS]: reply(500) }, '?returnTo=/home');
    expect(wrapper.text()).toContain('Failed to load scene details from the API.');
    expect(wrapper.get('.back-link').text()).toBe('Back to Home');
    api.routes[DETAILS] = build();
    await wrapper.get('.retry-button').trigger('click');
    await settle();
    expect(wrapper.get('h1').text()).toBe('Scene Title');
  });
});
