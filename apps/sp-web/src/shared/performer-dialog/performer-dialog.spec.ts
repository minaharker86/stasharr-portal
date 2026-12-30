import type { PerformerFeedItem } from '../../core/api/discover.types';
import {
  buildAutoRequest,
  buildScene,
  buildScenesFeed,
  buildStudioDetails,
} from '../../testing/fixtures';
import { openPage, pressEscape, settle, useRealTransitions } from '../../testing/open-page';

const LIST = 'GET /api/performers';
const SCENES = 'GET /api/performers/p1/scenes';
const FAVORITE = 'POST /api/performers/p1/favorite';
const performer: PerformerFeedItem = {
  id: 'p1',
  name: 'First',
  gender: null,
  sceneCount: 1,
  isFavorite: false,
  imageUrl: null,
  cardImageUrl: null,
};
const dialog = (name: string) => document.querySelector<HTMLElement>(`.${name}-dialog`);
const inDialog = (name: string, selector: string) =>
  dialog(name)!.querySelector<HTMLElement>(selector)!;
const pageIsLocked = () => document.body.classList.contains('p-overflow-hidden');

const open = (path: string) =>
  openPage(path, {
    [LIST]: { total: 1, page: 1, perPage: 24, hasMore: false, items: [performer] },
    [SCENES]: buildScenesFeed([buildScene()]),
    [FAVORITE]: { favorited: true, alreadyFavorited: false },
    'GET /api/performers/p1': { ...performer, aliases: [], images: [], mergedIds: [] },
    'GET /api/scenes': buildScenesFeed([buildScene()]),
    'GET /api/scenes/scene-1': {
      ...buildScene(),
      studioId: 'studio-1',
      studioImageUrl: 'http://cdn.local/studio.jpg',
      tags: [],
      performers: [performer],
      stash: null,
      whisparr: null,
    },
    'GET /api/studios/studio-1': buildStudioDetails(),
    'GET /api/studios/studio-1/auto-request': buildAutoRequest(),
  });

describe('performer dialog', () => {
  it('opens over the page, keeps its filters to itself, and updates the page', async () => {
    const { api, wrapper, url } = await open('/performers?sort=DEBUT');
    await wrapper.get('.performer-link-stretch').trigger('click');
    await settle();
    expect(url()).toBe('/performers?sort=DEBUT&performer=p1');
    expect(inDialog('performer', 'h1').textContent).toBe('First');
    expect(inDialog('performer', '.app-back-link')).toBeNull();
    expect(inDialog('performer', 'main')).toBeNull();

    inDialog('performer', '.sort-direction-toggle').click();
    inDialog('performer', '.favorite-indicator').click();
    await settle();
    expect(api.callsTo(SCENES).map(({ params }) => params.direction)).toEqual(['DESC', 'ASC']);
    expect(url()).toBe('/performers?sort=DEBUT&performer=p1');
    expect(wrapper.get('.performers-page .favorite-star').classes()).toContain('is-favorite');

    inDialog('performer', '[aria-label="Close performer"]').click();
    await settle();
    expect(url()).toBe('/performers?sort=DEBUT');
    expect(api.callsTo(LIST)).toHaveLength(1);
  });

  it('stays under a scene, which closes first on Escape', async () => {
    useRealTransitions();
    const { url } = await open('/performers?performer=p1');
    inDialog('performer', '.grid .media-link-stretch').click();
    await settle();
    expect(url()).toBe('/performers?performer=p1&scene=scene-1');

    pressEscape();
    await vi.waitFor(() => expect(dialog('scene')).toBeNull());
    expect(url()).toBe('/performers?performer=p1');
    expect(pageIsLocked()).toBe(true);

    pressEscape();
    await vi.waitFor(() => expect(dialog('performer')).toBeNull());
    expect(url()).toBe('/performers');
    expect(pageIsLocked()).toBe(false);
  });

  it('takes the place of a scene and a studio, and the Back button restores them', async () => {
    useRealTransitions();
    const { router, url } = await open('/scenes?studio=studio-1&scene=scene-1');
    inDialog('scene', '.performer-link-stretch').click();
    await settle();
    expect(url()).toBe('/scenes?performer=p1');
    await vi.waitFor(() => expect(dialog('scene') ?? dialog('studio')).toBeNull());
    expect(inDialog('performer', 'h1').textContent).toBe('First');
    expect(pageIsLocked()).toBe(true);

    router.back();
    await settle();
    expect(url()).toBe('/scenes?studio=studio-1&scene=scene-1');
    await vi.waitFor(() => expect(dialog('performer')).toBeNull());
    expect(dialog('scene')).not.toBeNull();
    expect(dialog('studio')).not.toBeNull();
  });

  it('gives way to a studio that opens from a scene above it', async () => {
    const { url } = await open('/performers?performer=p1&scene=scene-1');
    inDialog('scene', 'a.studio-logo-overlay').click();
    await settle();
    expect(url()).toBe('/performers?studio=studio-1');
    expect(dialog('performer')).toBeNull();
  });
});
