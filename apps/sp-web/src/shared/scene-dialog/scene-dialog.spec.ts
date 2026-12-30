import type { SceneDetails } from '../../core/api/discover.types';
import {
  buildAutoRequest,
  buildScene,
  buildScenesFeed,
  buildStudioDetails,
} from '../../testing/fixtures';
import { reply } from '../../testing/api';
import { openPage, pressEscape, settle, useRealTransitions } from '../../testing/open-page';

const details: SceneDetails = {
  id: 'scene-1',
  title: 'Scene Title',
  description: null,
  imageUrl: null,
  images: [],
  studioId: 'studio-1',
  studioIsFavorite: false,
  studio: 'Studio One',
  studioImageUrl: 'http://cdn.local/studio.jpg',
  studioUrl: null,
  releaseDate: null,
  duration: null,
  tags: [{ id: 't1', name: 'Tag', description: null }],
  performers: [],
  sourceUrls: [],
  source: 'STASHDB',
  status: { state: 'NOT_REQUESTED' },
  stash: null,
  whisparr: null,
};
const sceneDialog = () => document.querySelector<HTMLElement>('.scene-dialog');
const studioDialog = () => document.querySelector<HTMLElement>('.studio-dialog');
const requestDialog = () => document.querySelector<HTMLElement>('.request-dialog');
const inScene = (selector: string) => sceneDialog()!.querySelector<HTMLElement>(selector)!;
const pageIsLocked = () => document.body.classList.contains('p-overflow-hidden');

const open = (path: string, routes: Record<string, unknown> = {}) =>
  openPage(path, {
    'GET /api/scenes/scene-1': details,
    'GET /api/scenes': buildScenesFeed([buildScene()]),
    'GET /api/studios/studio-1': buildStudioDetails(),
    'GET /api/studios/studio-1/auto-request': buildAutoRequest(),
    'GET /api/requests/scene-1/options': reply(502),
    ...routes,
  });

describe('scene dialog', () => {
  it('opens over the page and leaves it as it was', async () => {
    const { api, wrapper, url } = await open('/scenes?sort=TITLE');
    await wrapper.get('.grid .media-link-stretch').trigger('click');
    await settle();
    expect(url()).toBe('/scenes?sort=TITLE&scene=scene-1');
    expect(inScene('h1').textContent).toBe('Scene Title');
    expect(inScene('.app-back-link')).toBeNull();
    expect(inScene('main')).toBeNull();

    inScene('[aria-label="Close scene"]').click();
    await settle();
    expect(url()).toBe('/scenes?sort=TITLE');
    expect(api.callsTo('GET /api/scenes')).toHaveLength(1);
  });

  it('closes when one of its links leads to another page', async () => {
    const { url } = await open('/scenes?scene=scene-1');
    inScene('.app-chip').click();
    await settle();
    expect(url()).toBe('/scenes?tags=t1&tagNames=Tag');
    expect(sceneDialog()).toBeNull();
  });

  it('leaves modified clicks to the browser', async () => {
    const { wrapper, url } = await open('/scenes');
    const link = wrapper.get('.grid .media-link-stretch');
    let prevented = true;
    // Runs after the link, and stops jsdom from following it.
    document.addEventListener(
      'click',
      (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    await link.trigger('click', { ctrlKey: true });
    await settle();
    expect(prevented).toBe(false);
    expect(url()).toBe('/scenes');
  });

  it('closes one dialog at a time on Escape', async () => {
    useRealTransitions();
    const { url } = await open('/scenes?studio=studio-1');
    studioDialog()!.querySelector<HTMLElement>('.grid .media-link-stretch')!.click();
    await settle();
    expect(url()).toBe('/scenes?studio=studio-1&scene=scene-1');
    inScene('.request-button').click();
    await settle();
    expect(requestDialog()).not.toBeNull();

    pressEscape();
    await vi.waitFor(() => expect(requestDialog()).toBeNull());
    expect(url()).toBe('/scenes?studio=studio-1&scene=scene-1');
    expect(pageIsLocked()).toBe(true);

    pressEscape();
    await vi.waitFor(() => expect(sceneDialog()).toBeNull());
    expect(url()).toBe('/scenes?studio=studio-1');
    expect(studioDialog()).not.toBeNull();
    expect(pageIsLocked()).toBe(true);

    pressEscape();
    await vi.waitFor(() => expect(studioDialog()).toBeNull());
    expect(url()).toBe('/scenes');
    expect(pageIsLocked()).toBe(false);
  });

  it('makes way for the studio, and comes back with the Back button', async () => {
    useRealTransitions();
    const { router, url } = await open('/scenes?scene=scene-1');
    inScene('a.studio-logo-overlay').click();
    await settle();
    expect(url()).toBe('/scenes?studio=studio-1');
    await vi.waitFor(() => expect(sceneDialog()).toBeNull());
    expect(studioDialog()).not.toBeNull();
    expect(pageIsLocked()).toBe(true);

    router.back();
    await settle();
    expect(url()).toBe('/scenes?scene=scene-1');
    await vi.waitFor(() => expect(studioDialog()).toBeNull());
    expect(inScene('h1').textContent).toBe('Scene Title');
    expect(pageIsLocked()).toBe(true);
  });

  it('updates the page and the studio under it', async () => {
    const { api, wrapper } = await open('/scenes?studio=studio-1&scene=scene-1', {
      'POST /api/scenes/studios/studio-1/favorite': { favorited: true, alreadyFavorited: false },
    });
    expect(wrapper.findAll('.request-cta')).toHaveLength(2);
    wrapper
      .findAllComponents({ name: 'SceneRequestDialog' })
      .at(-1)!
      .vm.$emit('submitted', 'scene-1');
    inScene('[aria-label="Favorite studio Studio One"]').click();
    await settle();
    expect(wrapper.findAll('.request-cta')).toHaveLength(0);
    expect(api.callsTo('GET /api/scenes/scene-1')).toHaveLength(2);
    expect(studioDialog()!.querySelector('.favorite-indicator .pi-star-fill')).not.toBeNull();
  });

  it('updates the performer under it', async () => {
    const performer = { gender: null, imageUrl: null, cardImageUrl: null, isFavorite: false };
    const { wrapper } = await open('/performer/p1?scene=scene-1', {
      'GET /api/performers/p1': {
        id: 'p1',
        name: 'First',
        aliases: [],
        images: [],
        mergedIds: [],
        isFavorite: false,
      },
      'GET /api/performers/p1/scenes': buildScenesFeed([]),
      'GET /api/scenes/scene-1': {
        ...details,
        performers: [{ id: 'p1', name: 'First', ...performer }],
      },
      'POST /api/performers/p1/favorite': { favorited: true, alreadyFavorited: false },
    });
    expect(wrapper.find('.performer-page .favorite-indicator .pi-star-fill').exists()).toBe(false);
    inScene('.performer-favorite').click();
    await settle();
    expect(wrapper.find('.performer-page .favorite-indicator .pi-star-fill').exists()).toBe(true);
    expect(inScene('.performer-favorite .pi-star-fill')).not.toBeNull();
  });
});
