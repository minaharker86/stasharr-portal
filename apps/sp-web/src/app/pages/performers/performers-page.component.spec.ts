import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of, throwError } from 'rxjs';
import { DiscoverService } from '../../core/api/discover.service';
import { PerformerFeedItem, PerformerFeedResponse } from '../../core/api/discover.types';
import { AppNotificationsService } from '../../core/notifications/app-notifications.service';
import { PerformersPageComponent } from './performers-page.component';

function buildPerformer(
  index: number,
  overrides: Partial<PerformerFeedItem> = {},
): PerformerFeedItem {
  return {
    id: `performer-${index}`,
    name: `Performer ${index}`,
    gender: 'NON_BINARY',
    sceneCount: index,
    isFavorite: false,
    imageUrl: null,
    cardImageUrl: null,
    ...overrides,
  };
}

function buildPage(
  items: PerformerFeedItem[],
  overrides: Partial<PerformerFeedResponse> = {},
): PerformerFeedResponse {
  return { total: items.length, page: 1, perPage: 24, hasMore: false, items, ...overrides };
}

describe('PerformersPageComponent', () => {
  const getPerformersFeed = vi.fn();
  const favoritePerformer = vi.fn();
  const notifications = { success: vi.fn(), info: vi.fn(), error: vi.fn() };
  let harness: RouterTestingHarness;
  let intersect: (isIntersecting: boolean) => void;
  const disconnect = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
          intersect = (isIntersecting) => callback([{ isIntersecting }]);
        }
        observe() {}
        unobserve() {}
        disconnect = disconnect;
      },
    );
    getPerformersFeed.mockImplementation(() => of(buildPage([buildPerformer(1)])));
    favoritePerformer.mockReturnValue(of({ favorited: true, alreadyFavorited: false }));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'performers', component: PerformersPageComponent }]),
        { provide: DiscoverService, useValue: { getPerformersFeed, favoritePerformer } },
        { provide: AppNotificationsService, useValue: notifications },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  async function settle(): Promise<void> {
    // The links use the router's URL, so let navigation finish before rendering.
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function open(url = '/performers'): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create(url);
    await settle();
    return harness.routeNativeElement!;
  }

  async function click(root: ParentNode, selector: string): Promise<void> {
    const element = root.querySelector<HTMLElement>(selector);
    expect(element, selector).not.toBeNull();
    element!.click();
    await settle();
  }

  const names = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('.performer-name'), (element) => element.textContent);
  const url = () => TestBed.inject(Router).url;

  it('loads the first page with the default filters', async () => {
    const root = await open();
    expect(getPerformersFeed).toHaveBeenCalledExactlyOnceWith(1, 24, {
      name: undefined,
      gender: undefined,
      sort: 'NAME',
      direction: 'ASC',
      favoritesOnly: false,
    });
    expect(root.textContent).toContain('Total performers: 1');
    expect(root.querySelector('.performer-gender')?.textContent).toBe('Non Binary');
    expect(root.querySelector('.performer-image.placeholder')?.textContent?.trim()).toBe('P');
  });

  it('loads once with the filters from the URL and links back to them', async () => {
    const root = await open('/performers?q=ann&gender=FEMALE&sort=DEBUT&dir=DESC&fav=1');
    expect(getPerformersFeed).toHaveBeenCalledExactlyOnceWith(1, 24, {
      name: 'ann',
      gender: 'FEMALE',
      sort: 'DEBUT',
      direction: 'DESC',
      favoritesOnly: true,
    });
    const href = root.querySelector('.performer-link-stretch')!.getAttribute('href')!;
    const link = new URL(href, 'http://localhost');
    expect(link.pathname).toBe('/performer/performer-1');
    expect(link.searchParams.get('returnTo')).toBe(url());
  });

  it('ignores unknown filter values in the URL', async () => {
    await open('/performers?gender=X&sort=X&dir=X&fav=X');
    expect(getPerformersFeed.mock.lastCall?.[2]).toEqual({
      name: undefined,
      gender: undefined,
      sort: 'NAME',
      direction: 'ASC',
      favoritesOnly: false,
    });
  });

  it('keeps filters in the URL, leaves defaults out, and follows URL changes', async () => {
    const root = await open('/performers?other=1');
    await click(root, '.sort-direction-toggle');
    expect(url()).toBe('/performers?other=1&dir=DESC');
    await click(root, 'input#performers-favorites-only');
    expect(url()).toBe('/performers?other=1&dir=DESC&fav=1');
    expect(getPerformersFeed).toHaveBeenCalledTimes(3);

    await TestBed.inject(Router).navigateByUrl('/performers?other=1');
    await settle();
    expect(getPerformersFeed).toHaveBeenCalledTimes(4);
    expect(getPerformersFeed.mock.lastCall?.[2]).toMatchObject({
      direction: 'ASC',
      favoritesOnly: false,
    });
  });

  it('searches by name once typing stops', async () => {
    const root = await open();
    const input = root.querySelector<HTMLInputElement>('input[type="text"]')!;
    for (const value of ['a', 'an', ' ann ']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    expect(getPerformersFeed).toHaveBeenCalledTimes(1);

    await vi.waitFor(() => expect(getPerformersFeed).toHaveBeenCalledTimes(2));
    expect(getPerformersFeed.mock.lastCall?.[2].name).toBe('ann');
    await settle();
    expect(url()).toBe('/performers?q=ann');
  });

  it('adds the next page when the end of the list comes into view', async () => {
    getPerformersFeed
      .mockReturnValueOnce(of(buildPage([buildPerformer(1)], { hasMore: true, total: 2 })))
      .mockReturnValueOnce(of(buildPage([buildPerformer(2)], { page: 2, total: 2 })));
    const root = await open();

    intersect(true);
    await settle();
    expect(getPerformersFeed.mock.lastCall?.[0]).toBe(2);
    expect(names(root)).toEqual(['Performer 1', 'Performer 2']);

    intersect(true);
    expect(getPerformersFeed).toHaveBeenCalledTimes(2);
  });

  it('ignores an outdated response and then loads the current filters', async () => {
    const outdated = new Subject<PerformerFeedResponse>();
    getPerformersFeed.mockReturnValueOnce(outdated);
    const root = await open();
    await click(root, '.sort-direction-toggle');
    expect(getPerformersFeed).toHaveBeenCalledTimes(1);

    getPerformersFeed.mockReturnValueOnce(of(buildPage([buildPerformer(2)])));
    outdated.next(buildPage([buildPerformer(1)]));
    outdated.complete();
    await settle();

    expect(getPerformersFeed).toHaveBeenCalledTimes(2);
    expect(getPerformersFeed.mock.lastCall?.[2].direction).toBe('DESC');
    expect(names(root)).toEqual(['Performer 2']);
  });

  it('retries a failed first page', async () => {
    getPerformersFeed.mockReturnValueOnce(throwError(() => new Error('failed')));
    const root = await open();
    expect(root.textContent).toContain('Failed to load performers feed from the API.');

    await click(root, '.retry-button');
    expect(names(root)).toEqual(['Performer 1']);
  });

  it('keeps the list when loading more fails, and retries that page', async () => {
    const failing = new Subject<PerformerFeedResponse>();
    getPerformersFeed
      .mockReturnValueOnce(of(buildPage([buildPerformer(1)], { hasMore: true })))
      .mockReturnValueOnce(failing);
    const root = await open();
    // The end of the list leaves the view before the response, so only the button retries.
    intersect(true);
    intersect(false);
    failing.error(new Error('failed'));
    await settle();
    expect(root.textContent).toContain('Failed to load more performers.');
    expect(names(root)).toEqual(['Performer 1']);

    getPerformersFeed.mockReturnValueOnce(of(buildPage([buildPerformer(2)], { page: 2 })));
    await click(root, '.retry-button');
    expect(getPerformersFeed.mock.lastCall?.[0]).toBe(2);
    expect(names(root)).toEqual(['Performer 1', 'Performer 2']);
    expect(root.textContent).not.toContain('Failed to load more performers.');
  });

  it('marks a favorite once and stays on the page', async () => {
    const response = new Subject<{ favorited: boolean; alreadyFavorited: boolean }>();
    favoritePerformer.mockReturnValue(response);
    const root = await open();
    await click(root, '.favorite-star');
    await click(root, '.favorite-star');
    expect(favoritePerformer).toHaveBeenCalledExactlyOnceWith('performer-1', true);
    expect(root.querySelector<HTMLButtonElement>('.favorite-star')!.disabled).toBe(true);

    response.next({ favorited: true, alreadyFavorited: false });
    response.complete();
    await settle();
    const star = root.querySelector<HTMLButtonElement>('.favorite-star')!;
    expect(star.disabled).toBe(false);
    expect(star.getAttribute('aria-label')).toBe('Unfavorite performer');
    expect(notifications.success).toHaveBeenCalledExactlyOnceWith('Performer favorited');
    expect(url()).toBe('/performers');
  });

  it('says when a performer was already a favorite', async () => {
    favoritePerformer.mockReturnValue(of({ favorited: true, alreadyFavorited: true }));
    await click(await open(), '.favorite-star');
    expect(notifications.info).toHaveBeenCalledWith('Performer already favorited');
    expect(notifications.success).not.toHaveBeenCalled();
  });

  it('reports a failed favorite and leaves the star unchanged', async () => {
    favoritePerformer.mockReturnValue(throwError(() => new Error('failed')));
    const root = await open();
    await click(root, '.favorite-star');
    expect(notifications.error).toHaveBeenCalledWith('Failed to favorite performer');
    expect(root.querySelector('.favorite-star')!.classList).not.toContain('is-favorite');
  });

  it('reloads after removing a favorite from the favorites-only list', async () => {
    getPerformersFeed
      .mockReturnValueOnce(of(buildPage([buildPerformer(1, { isFavorite: true })])))
      .mockReturnValueOnce(of(buildPage([])));
    const root = await open('/performers?fav=1');
    await click(root, '.favorite-star');
    expect(getPerformersFeed).toHaveBeenCalledTimes(2);
    expect(root.textContent).toContain('No performers are available for the current filters.');
  });

  it('stops observing when the page closes', async () => {
    await open();
    harness.fixture.destroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
