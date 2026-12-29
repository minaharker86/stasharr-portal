import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DiscoverService } from '../../core/api/discover.service';
import { AppNotificationsService } from '../../core/notifications/app-notifications.service';
import { StudioDialogComponent } from './studio-dialog.component';
import { StudioDialogService } from './studio-dialog.service';
import { StudioLinkDirective } from './studio-link.directive';

@Component({ template: '' })
class BlankPageComponent {}

@Component({
  imports: [StudioDialogComponent, StudioLinkDirective],
  template: `<a class="opener" appStudioLink="studio-1">Open</a><app-studio-dialog />`,
})
class HostComponent {}

describe('StudioDialogComponent', () => {
  const getStudioDetails = vi.fn();
  const getScenesFeed = vi.fn();

  beforeEach(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    getStudioDetails.mockReset();
    getStudioDetails.mockImplementation((id: string) =>
      of({
        id,
        name: `Name of ${id}`,
        aliases: [],
        deleted: false,
        isFavorite: false,
        createdAt: null,
        updatedAt: null,
        imageUrl: null,
        images: [],
        urls: [],
        parentStudio: null,
        childStudios:
          id === 'studio-1' ? [{ id: 'child-1', name: 'Child', aliases: [], imageUrl: null }] : [],
      }),
    );
    getScenesFeed.mockReset();
    getScenesFeed.mockReturnValue(
      of({ total: 0, page: 1, perPage: 24, hasMore: false, items: [] }),
    );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: BlankPageComponent }]),
        { provide: DiscoverService, useValue: { getStudioDetails, getScenesFeed } },
        {
          provide: AppNotificationsService,
          useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
        },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  async function render(url: string) {
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const fixture = TestBed.createComponent(HostComponent);
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    return { router, settle, root: fixture.nativeElement as HTMLElement };
  }

  it('opens over the current page and ignores the filters of that page', async () => {
    const { router, settle, root } = await render('/scenes?sort=TITLE&dir=ASC');
    expect(document.querySelector('app-studio-page')).toBeNull();

    root.querySelector<HTMLElement>('.opener')!.click();
    await settle();

    expect(router.url).toBe('/scenes?sort=TITLE&dir=ASC&studio=studio-1');
    expect(document.querySelector('app-studio-page h1')?.textContent).toBe('Name of studio-1');
    expect(document.querySelector('app-studio-page .back-link')).toBeNull();
    expect(getScenesFeed.mock.lastCall?.slice(2, 4)).toEqual(['DATE', 'DESC']);
    expect(getScenesFeed.mock.lastCall?.[7]).toEqual(['studio-1']);
  });

  it('keeps scene filters out of the URL of the page underneath', async () => {
    const { router, settle } = await render('/scenes?studio=studio-1');
    document.querySelector<HTMLElement>('app-studio-page .sort-direction-toggle')!.click();
    await settle();

    expect(getScenesFeed.mock.lastCall?.[3]).toBe('ASC');
    expect(router.url).toBe('/scenes?studio=studio-1');
  });

  it('shows a child studio in the same dialog', async () => {
    const { router, settle } = await render('/scenes?studio=studio-1');
    document.querySelector<HTMLElement>('app-studio-page .child-card a')!.click();
    await settle();

    expect(router.url).toBe('/scenes?studio=child-1');
    expect(document.querySelector('app-studio-page h1')?.textContent).toBe('Name of child-1');
  });

  it('removes only its own parameter when it closes', async () => {
    const { router, settle } = await render('/scenes?sort=TITLE&studio=studio-1');
    TestBed.inject(StudioDialogService).close();
    await settle();

    expect(router.url).toBe('/scenes?sort=TITLE');
    expect(document.querySelector('app-studio-page')).toBeNull();
  });

  it('leaves modified clicks to the browser', async () => {
    const { router, settle, root } = await render('/scenes');
    const opener = root.querySelector<HTMLElement>('.opener')!;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    opener.addEventListener('click', (e) => {
      expect(e.defaultPrevented).toBe(false);
      e.preventDefault();
    });
    opener.dispatchEvent(event);
    await settle();

    expect(opener.getAttribute('href')).toBe('/studio/studio-1');
    expect(router.url).toBe('/scenes');
  });

  it('searches scene titles within the studio', async () => {
    const { router } = await render('/scenes?title=other&studio=studio-1');
    const input = document.querySelector<HTMLInputElement>('app-studio-page .title-input')!;
    expect(input.value).toBe('');

    input.value = 'beach';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(getScenesFeed.mock.lastCall?.[8]).toBe('beach'));

    expect(getScenesFeed.mock.lastCall?.[7]).toEqual(['studio-1']);
    expect(router.url).toBe('/scenes?title=other&studio=studio-1');
  });
});
