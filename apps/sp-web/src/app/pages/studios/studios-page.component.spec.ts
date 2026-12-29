import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of, throwError } from 'rxjs';
import { DiscoverService } from '../../core/api/discover.service';
import { StudioFeedItem, StudioFeedResponse } from '../../core/api/discover.types';
import { AppNotificationsService } from '../../core/notifications/app-notifications.service';
import { StudioDialogService } from '../../shared/studio-dialog/studio-dialog.service';
import { StudiosPageComponent } from './studios-page.component';

const STORAGE_KEY = 'sp-studios-display';
const TOTAL = 60;

function buildStudio(index: number): StudioFeedItem {
  return {
    id: `studio-${index}`,
    name: `Studio ${index}`,
    isFavorite: false,
    imageUrl: null,
    parentStudio: index === 1 ? { id: 'parent', name: 'Parent Co' } : null,
    childStudios: [],
  };
}

function buildPage(page: number, perPage: number, total = TOTAL): StudioFeedResponse {
  const start = (page - 1) * perPage;
  const count = Math.max(0, Math.min(perPage, total - start));
  return {
    total,
    page,
    perPage,
    hasMore: page * perPage < total,
    items: Array.from({ length: count }, (_, i) => buildStudio(start + i + 1)),
  };
}

describe('StudiosPageComponent', () => {
  const getStudiosFeed = vi.fn();
  const favoriteStudio = vi.fn();
  let harness: RouterTestingHarness;

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    // 940px fits four 220px cards with 12px gaps.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(940);
    getStudiosFeed.mockReset();
    getStudiosFeed.mockImplementation((page: number, perPage: number) =>
      of(buildPage(page, perPage)),
    );
    favoriteStudio.mockReset();
    favoriteStudio.mockReturnValue(of({ favorited: true, alreadyFavorited: false }));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'studios', component: StudiosPageComponent }]),
        { provide: DiscoverService, useValue: { getStudiosFeed, favoriteStudio } },
        {
          provide: AppNotificationsService,
          useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
        },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  async function open(url = '/studios'): Promise<HTMLElement> {
    harness = await RouterTestingHarness.create(url);
    await settle();
    return harness.routeNativeElement!;
  }

  async function settle(): Promise<void> {
    harness.detectChanges();
    await (harness.fixture as ComponentFixture<unknown>).whenStable();
    harness.detectChanges();
  }

  async function click(root: HTMLElement, selector: string): Promise<void> {
    const element = root.querySelector<HTMLElement>(selector);
    expect(element, selector).not.toBeNull();
    element!.click();
    await settle();
  }

  async function chooseDisplay(root: HTMLElement, label: string): Promise<void> {
    const button = Array.from(
      root.querySelectorAll<HTMLElement>('.display-toggle .p-togglebutton'),
    ).find((candidate) => candidate.textContent?.trim() === label);
    expect(button, label).toBeDefined();
    button!.click();
    await settle();
  }

  it('uses infinite scroll by default', async () => {
    const root = await open();

    expect(getStudiosFeed).toHaveBeenCalledTimes(1);
    expect(getStudiosFeed.mock.calls[0].slice(0, 2)).toEqual([1, 24]);
    expect(root.querySelector('.load-sentinel')).not.toBeNull();
    expect(root.querySelector('p-paginator')).toBeNull();
  });

  it('falls back to infinite scroll for an unknown stored value', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'carousel');
    const root = await open();
    expect(root.querySelector('.load-sentinel')).not.toBeNull();
  });

  it('switches to a three-row grid and stores the choice', async () => {
    const root = await open();
    await chooseDisplay(root, 'Grid');

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('grid');
    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([1, 12]);
    expect(root.querySelectorAll('.studio-card')).toHaveLength(12);
    expect(root.querySelector('.load-sentinel')).toBeNull();
  });

  it('replaces the studios and updates the URL when the page changes', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const root = await open();
    await click(root, '.p-paginator-next');

    expect(getStudiosFeed).toHaveBeenCalledTimes(2);
    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([2, 12]);
    expect(root.querySelectorAll('.studio-card')).toHaveLength(12);
    expect(root.querySelector('.studio-name')?.textContent).toBe('Studio 13');
    expect(TestBed.inject(Router).url).toBe('/studios?page=2');
  });

  it('keeps the paginator while the next page loads and drops outdated responses', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const root = await open();
    const slow = new Subject<StudioFeedResponse>();
    getStudiosFeed.mockReturnValueOnce(slow);

    await click(root, '.p-paginator-next');
    expect(root.querySelector('.studio-name')?.textContent).toBe('Studio 1');
    await click(root, '.p-paginator-next');

    slow.next(buildPage(2, 12));
    slow.complete();
    await settle();
    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([3, 12]);
    expect(root.querySelector('.studio-name')?.textContent).toBe('Studio 25');
  });

  it('restores the page from the URL and returns to page one on a sort change', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const root = await open('/studios?page=2');
    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([2, 25]);

    await click(root, '.name-sort');
    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([1, 25]);
    expect(getStudiosFeed.mock.lastCall?.[2]).toMatchObject({ sort: 'NAME', direction: 'DESC' });
    expect(TestBed.inject(Router).url).toBe('/studios?dir=DESC');
  });

  it('moves to the last page when the requested page is past the end', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const root = await open('/studios?page=9');

    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([3, 25]);
    expect(root.querySelectorAll('.studio-table tbody tr')).toHaveLength(10);
  });

  it('shows the parent studio, links and favorite toggle in the table', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'table');
    const root = await open();
    const row = root.querySelector<HTMLElement>('.studio-table tbody tr')!;

    expect(row.textContent).toContain('Parent Co');
    const links = Array.from(row.querySelectorAll('a')).map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/studio/studio-1', '/studio/studio-1']);

    await click(root, '.studio-table tbody button.table-action');
    expect(favoriteStudio).toHaveBeenCalledWith('studio-1', true);
    expect(root.querySelector('.studio-table tbody .pi-star-fill')).not.toBeNull();
  });

  it('retries the same page after an error', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const root = await open();
    getStudiosFeed.mockReturnValueOnce(throwError(() => new Error('offline')));

    await click(root, '.p-paginator-next');
    expect(root.textContent).toContain('Failed to load studios feed');
    await click(root, '.retry-button');
    expect(getStudiosFeed.mock.lastCall?.slice(0, 2)).toEqual([2, 12]);
    expect(root.querySelector('.studio-name')?.textContent).toBe('Studio 13');
  });

  it('opens a studio without reloading the list and applies favorites from the dialog', async () => {
    window.localStorage.setItem(STORAGE_KEY, 'grid');
    const root = await open('/studios?page=2');

    await click(root, '.studio-link-stretch');
    expect(TestBed.inject(Router).url).toBe('/studios?page=2&studio=studio-13');
    expect(getStudiosFeed).toHaveBeenCalledTimes(1);

    const dialog = TestBed.inject(StudioDialogService);
    dialog.notifyFavoriteChanged({ studioId: 'studio-13', isFavorite: true });
    dialog.close();
    await settle();
    expect(root.querySelector('.studio-card .pi-star-fill')).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/studios?page=2');
    expect(getStudiosFeed).toHaveBeenCalledTimes(1);
  });
});
