import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { ProgressSpinner } from 'primeng/progressspinner';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { DiscoverService } from '../../core/api/discover.service';
import { AppNotificationsService } from '../../core/notifications/app-notifications.service';
import {
  StudiosDisplayMode,
  StudiosDisplayService,
} from '../../core/preferences/studios-display.service';
import { SortDirection, StudioFeedItem, StudioFeedSort } from '../../core/api/discover.types';
import { StudioDialogService } from '../../shared/studio-dialog/studio-dialog.service';
import { StudioLinkDirective } from '../../shared/studio-dialog/studio-link.directive';

@Component({
  selector: 'app-studios-page',
  imports: [
    FormsModule,
    InputText,
    Message,
    Paginator,
    ProgressSpinner,
    Select,
    SelectButton,
    StudioLinkDirective,
    TableModule,
    ToggleSwitch,
    ButtonDirective,
  ],
  templateUrl: './studios-page.component.html',
  styleUrl: './studios-page.component.scss',
})
export class StudiosPageComponent implements OnInit, AfterViewInit, OnDestroy {
  private static readonly PAGE_SIZE = 24;
  private static readonly GRID_ROWS = 3;
  private static readonly GRID_MIN_CARD_WIDTH_PX = 220;
  private static readonly GRID_GAP_PX = 12;
  private static readonly SINGLE_COLUMN_VIEWPORT_PX = 600;
  private static readonly TABLE_PAGE_SIZE = 25;
  private static readonly NAME_FILTER_DEBOUNCE_MS = 300;
  private static readonly DEFAULT_SORT: StudioFeedSort = 'NAME';
  private static readonly DEFAULT_DIRECTION: SortDirection = 'ASC';

  protected static readonly SORT_OPTIONS: Array<{
    value: StudioFeedSort;
    label: string;
  }> = [
    { value: 'NAME', label: 'Name' },
    { value: 'CREATED_AT', label: 'Created At' },
    { value: 'UPDATED_AT', label: 'Updated At' },
  ];

  protected static readonly DISPLAY_OPTIONS: Array<{
    value: StudiosDisplayMode;
    label: string;
  }> = [
    { value: 'infinite', label: 'Scroll' },
    { value: 'grid', label: 'Grid' },
    { value: 'table', label: 'Table' },
  ];

  private readonly discoverService = inject(DiscoverService);
  private readonly notifications = inject(AppNotificationsService);
  private readonly displayService = inject(StudiosDisplayService);
  private readonly studioDialog = inject(StudioDialogService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly nameFilterTerms = new Subject<string>();
  private nameFilterSubscription: Subscription | null = null;
  private favoriteChangesSubscription: Subscription | null = null;
  private queryParamSubscription: Subscription | null = null;
  private observer: IntersectionObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private sentinelElement: HTMLDivElement | null = null;
  private sentinelIntersecting = false;
  private feedVersion = 0;
  private pendingReload = false;
  private hasHydratedFromUrl = false;

  // Always rendered and as wide as the grid, so columns are known before studios load.
  @ViewChild('controlsShell', { static: true })
  private controlsShell!: ElementRef<HTMLElement>;

  @ViewChild('loadMoreSentinel')
  set loadMoreSentinel(elementRef: ElementRef<HTMLDivElement> | undefined) {
    const nextElement = elementRef?.nativeElement ?? null;
    if (this.sentinelElement === nextElement) {
      return;
    }

    if (this.observer && this.sentinelElement) {
      this.observer.unobserve(this.sentinelElement);
    }

    this.sentinelElement = nextElement;
    if (!nextElement) {
      this.sentinelIntersecting = false;
    }

    if (this.observer && this.sentinelElement) {
      this.observer.observe(this.sentinelElement);
    }
  }

  protected readonly loading = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly loadMoreError = signal<string | null>(null);
  protected readonly total = signal(0);
  protected readonly page = signal(0);
  protected readonly hasMore = signal(true);
  protected readonly inFlight = signal(false);
  protected readonly items = signal<StudioFeedItem[]>([]);
  protected readonly nameFilter = signal('');
  protected readonly selectedSort = signal<StudioFeedSort>(StudiosPageComponent.DEFAULT_SORT);
  protected readonly selectedDirection = signal<SortDirection>(
    StudiosPageComponent.DEFAULT_DIRECTION,
  );
  protected readonly favoritesOnly = signal(false);
  protected readonly favoriteInFlightById = signal<Record<string, boolean>>({});
  protected readonly sortOptions = StudiosPageComponent.SORT_OPTIONS;
  protected readonly displayOptions = StudiosPageComponent.DISPLAY_OPTIONS;
  protected readonly displayMode = this.displayService.mode;
  protected readonly paged = computed(() => this.displayMode() !== 'infinite');
  protected readonly currentPage = signal(1);
  protected readonly gridColumns = signal(1);
  protected readonly rowsPerPage = computed(() =>
    this.displayMode() === 'grid'
      ? this.gridColumns() * StudiosPageComponent.GRID_ROWS
      : StudiosPageComponent.TABLE_PAGE_SIZE,
  );
  protected readonly firstRow = computed(() => (this.currentPage() - 1) * this.rowsPerPage());
  protected readonly gridTemplateColumns = computed(() =>
    this.displayMode() === 'grid' ? `repeat(${this.gridColumns()}, minmax(0, 1fr))` : null,
  );

  ngOnInit(): void {
    this.setupNameFilterDebounce();
    this.favoriteChangesSubscription = this.studioDialog.favoriteChanges.subscribe(
      ({ studioId, isFavorite }) => this.setStudioFavorite(studioId, isFavorite),
    );
  }

  ngAfterViewInit(): void {
    // The grid page size depends on the rendered width, so measure before the first load.
    this.gridColumns.set(this.measureGridColumns());
    this.setupResizeObserver();
    this.setupUrlStateSync();
    this.setupIntersectionObserver();
  }

  ngOnDestroy(): void {
    if (this.observer && this.sentinelElement) {
      this.observer.unobserve(this.sentinelElement);
    }
    this.observer?.disconnect();
    this.resizeObserver?.disconnect();
    this.nameFilterSubscription?.unsubscribe();
    this.queryParamSubscription?.unsubscribe();
    this.favoriteChangesSubscription?.unsubscribe();
  }

  protected hasItems(): boolean {
    return this.items().length > 0;
  }

  protected retryInitialLoad(): void {
    if (this.inFlight()) {
      return;
    }

    this.error.set(null);
    this.loadFeed();
  }

  protected retryLoadMore(): void {
    if (this.inFlight() || !this.hasMore()) {
      return;
    }

    this.loadMoreError.set(null);
    this.loadNextPage();
  }

  protected onDisplayModeChanged(nextMode: StudiosDisplayMode): void {
    if (this.displayMode() === nextMode) {
      return;
    }

    this.displayService.setMode(nextMode);
    this.currentPage.set(1);
    this.syncUrlWithCurrentFilters(true);
    this.resetFeedAndReload();
  }

  protected onPageChanged(event: PaginatorState): void {
    this.goToPage((event.page ?? 0) + 1, false);
  }

  protected onNameHeaderClicked(): void {
    if (this.selectedSort() === 'NAME') {
      this.toggleSortDirection();
    } else {
      this.onSortChanged('NAME');
    }
  }

  protected nameAriaSort(): 'ascending' | 'descending' | 'none' {
    if (this.selectedSort() !== 'NAME') {
      return 'none';
    }
    return this.selectedDirection() === 'ASC' ? 'ascending' : 'descending';
  }

  protected onNameFilterChanged(nextValue: string): void {
    this.nameFilter.set(nextValue);
    this.currentPage.set(1);
    this.syncUrlWithCurrentFilters(true);
    this.nameFilterTerms.next(nextValue);
  }

  protected onSortChanged(nextValue: string): void {
    if (nextValue === 'NAME' || nextValue === 'CREATED_AT' || nextValue === 'UPDATED_AT') {
      if (this.selectedSort() === nextValue) {
        return;
      }

      this.selectedSort.set(nextValue);
      this.currentPage.set(1);
      this.syncUrlWithCurrentFilters(false);
      this.resetFeedAndReload();
    }
  }

  protected onDirectionChanged(nextValue: string): void {
    if (nextValue !== 'ASC' && nextValue !== 'DESC') {
      return;
    }

    if (this.selectedDirection() === nextValue) {
      return;
    }

    this.selectedDirection.set(nextValue);
    this.currentPage.set(1);
    this.syncUrlWithCurrentFilters(false);
    this.resetFeedAndReload();
  }

  protected toggleSortDirection(): void {
    this.onDirectionChanged(this.selectedDirection() === 'ASC' ? 'DESC' : 'ASC');
  }

  protected sortDirectionIconClass(): string {
    return this.selectedDirection() === 'ASC'
      ? 'pi pi-sort-amount-up-alt'
      : 'pi pi-sort-amount-down-alt';
  }

  protected sortDirectionToggleLabel(): string {
    return this.selectedDirection() === 'ASC'
      ? 'Sort direction: ascending. Toggle to descending.'
      : 'Sort direction: descending. Toggle to ascending.';
  }

  protected onFavoritesOnlyChanged(nextValue: boolean): void {
    if (this.favoritesOnly() === nextValue) {
      return;
    }

    this.favoritesOnly.set(nextValue);
    this.currentPage.set(1);
    this.syncUrlWithCurrentFilters(false);
    this.resetFeedAndReload();
  }

  protected studioInitial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed[0]!.toUpperCase() : '?';
  }

  protected favoriteToggleLabel(isFavorite: boolean): string {
    return isFavorite ? 'Unfavorite studio' : 'Favorite studio';
  }

  protected favoriteToggleBusy(studioId: string): boolean {
    return this.favoriteInFlightById()[studioId] === true;
  }

  protected toggleStudioFavorite(event: Event, studio: StudioFeedItem): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.favoriteToggleBusy(studio.id)) {
      return;
    }

    const nextFavorite = !studio.isFavorite;
    this.setFavoriteToggleBusy(studio.id, true);

    this.discoverService
      .favoriteStudio(studio.id, nextFavorite)
      .pipe(
        finalize(() => {
          this.setFavoriteToggleBusy(studio.id, false);
        }),
      )
      .subscribe({
        next: (result) => {
          if (this.favoritesOnly() && !nextFavorite) {
            if (this.paged()) {
              this.reloadCurrentPage();
            } else {
              this.resetFeedAndReload();
            }
          } else {
            this.setStudioFavorite(studio.id, nextFavorite);
          }

          if (nextFavorite && result.alreadyFavorited) {
            this.notifications.info('Studio already favorited');
            return;
          }

          this.notifications.success(nextFavorite ? 'Studio favorited' : 'Studio unfavorited');
        },
        error: () => {
          this.notifications.error(
            nextFavorite ? 'Failed to favorite studio' : 'Failed to unfavorite studio',
          );
        },
      });
  }

  protected childStudiosPreview(item: StudioFeedItem): string[] {
    return item.childStudios.slice(0, 3).map((child) => child.name);
  }

  protected childStudiosOverflowCount(item: StudioFeedItem): number {
    const overflow = item.childStudios.length - 3;
    return overflow > 0 ? overflow : 0;
  }

  private loadFeed(): void {
    if (this.paged()) {
      this.loadCurrentPage();
    } else {
      this.loadNextPage();
    }
  }

  private goToPage(page: number, replaceUrl: boolean): void {
    if (this.currentPage() === page) {
      return;
    }

    this.currentPage.set(page);
    this.syncUrlWithCurrentFilters(replaceUrl);
    this.reloadCurrentPage();
  }

  /** Keeps the current rows on screen while the requested page loads. */
  private reloadCurrentPage(): void {
    this.feedVersion += 1;
    this.loadCurrentPage();
  }

  private loadCurrentPage(): void {
    if (this.inFlight()) {
      this.pendingReload = true;
      return;
    }

    const requestVersion = this.feedVersion;
    const perPage = this.rowsPerPage();
    this.inFlight.set(true);
    this.loading.set(true);
    this.error.set(null);

    this.discoverService
      .getStudiosFeed(this.currentPage(), perPage, this.currentFilters())
      .pipe(
        finalize(() => {
          this.inFlight.set(false);

          if (requestVersion !== this.feedVersion) {
            if (this.pendingReload) {
              this.pendingReload = false;
              this.loadFeed();
            }
            return;
          }

          this.loading.set(false);
        }),
      )
      .subscribe({
        next: (response) => {
          if (requestVersion !== this.feedVersion) {
            return;
          }

          // The page can be past the end after an unfavorite or from an old link.
          const lastPage = Math.max(1, Math.ceil(response.total / perPage));
          if (this.currentPage() > lastPage) {
            this.goToPage(lastPage, true);
            return;
          }

          this.total.set(response.total);
          this.items.set(response.items);
        },
        error: () => {
          if (requestVersion !== this.feedVersion) {
            return;
          }

          this.items.set([]);
          this.error.set('Failed to load studios feed from the API.');
        },
      });
  }

  private currentFilters(): {
    name: string | undefined;
    sort: StudioFeedSort;
    direction: SortDirection;
    favoritesOnly: boolean;
  } {
    return {
      name: this.normalizedNameFilter(),
      sort: this.selectedSort(),
      direction: this.selectedDirection(),
      favoritesOnly: this.favoritesOnly(),
    };
  }

  private loadNextPage(): void {
    if (this.inFlight() || !this.hasMore()) {
      return;
    }

    const nextPage = this.page() + 1;
    const isInitialPage = nextPage === 1;
    const requestVersion = this.feedVersion;
    this.inFlight.set(true);

    if (isInitialPage) {
      this.loading.set(true);
      this.error.set(null);
    } else {
      this.loadingMore.set(true);
      this.loadMoreError.set(null);
    }

    this.discoverService
      .getStudiosFeed(nextPage, StudiosPageComponent.PAGE_SIZE, this.currentFilters())
      .pipe(
        finalize(() => {
          this.inFlight.set(false);

          if (requestVersion !== this.feedVersion) {
            if (this.pendingReload) {
              this.pendingReload = false;
              this.loadFeed();
            }
            return;
          }

          if (isInitialPage) {
            this.loading.set(false);
          } else {
            this.loadingMore.set(false);
          }

          if (this.sentinelIntersecting && this.hasMore()) {
            this.loadNextPage();
          }
        }),
      )
      .subscribe({
        next: (response) => {
          if (requestVersion !== this.feedVersion) {
            return;
          }

          this.total.set(response.total);
          this.page.set(response.page);
          this.hasMore.set(response.hasMore);
          this.items.update((current) =>
            isInitialPage ? response.items : [...current, ...response.items],
          );
        },
        error: () => {
          if (requestVersion !== this.feedVersion) {
            return;
          }

          if (isInitialPage) {
            this.error.set('Failed to load studios feed from the API.');
          } else {
            this.loadMoreError.set('Failed to load more studios.');
          }
        },
      });
  }

  private normalizedNameFilter(): string | undefined {
    const normalizedName = this.nameFilter().trim();
    return normalizedName.length > 0 ? normalizedName : undefined;
  }

  private setupUrlStateSync(): void {
    this.queryParamSubscription = this.route.queryParamMap.subscribe((queryParamMap) => {
      const urlState = this.readUrlState(queryParamMap);
      const changed = this.applyUrlState(urlState);
      if (!this.hasHydratedFromUrl || changed) {
        this.hasHydratedFromUrl = true;
        this.resetFeedAndReload();
        return;
      }

      this.hasHydratedFromUrl = true;
    });
  }

  private readUrlState(queryParamMap: import('@angular/router').ParamMap): {
    name: string;
    sort: StudioFeedSort;
    direction: SortDirection;
    favoritesOnly: boolean;
    page: number;
  } {
    const name = (queryParamMap.get('q') ?? '').trim();

    const sortParam = queryParamMap.get('sort');
    const sort: StudioFeedSort =
      sortParam === 'NAME' || sortParam === 'CREATED_AT' || sortParam === 'UPDATED_AT'
        ? sortParam
        : StudiosPageComponent.DEFAULT_SORT;
    const directionParam = queryParamMap.get('dir');
    const direction: SortDirection =
      directionParam === 'ASC' || directionParam === 'DESC'
        ? directionParam
        : StudiosPageComponent.DEFAULT_DIRECTION;

    const favoritesOnlyParam = queryParamMap.get('fav');
    const favoritesOnly = favoritesOnlyParam === '1' || favoritesOnlyParam === 'true';

    const pageParam = Number(queryParamMap.get('page'));
    const page = this.paged() && Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

    return {
      name,
      sort,
      direction,
      favoritesOnly,
      page,
    };
  }

  private applyUrlState(state: {
    name: string;
    sort: StudioFeedSort;
    direction: SortDirection;
    favoritesOnly: boolean;
    page: number;
  }): boolean {
    const changed =
      this.nameFilter().trim() !== state.name ||
      this.selectedSort() !== state.sort ||
      this.selectedDirection() !== state.direction ||
      this.favoritesOnly() !== state.favoritesOnly ||
      this.currentPage() !== state.page;

    if (!changed) {
      return false;
    }

    this.nameFilter.set(state.name);
    this.selectedSort.set(state.sort);
    this.selectedDirection.set(state.direction);
    this.favoritesOnly.set(state.favoritesOnly);
    this.currentPage.set(state.page);
    return true;
  }

  private syncUrlWithCurrentFilters(replaceUrl: boolean): void {
    const normalizedName = this.nameFilter().trim();
    const next = {
      q: normalizedName.length > 0 ? normalizedName : null,
      sort: this.selectedSort() === StudiosPageComponent.DEFAULT_SORT ? null : this.selectedSort(),
      dir:
        this.selectedDirection() === StudiosPageComponent.DEFAULT_DIRECTION
          ? null
          : this.selectedDirection(),
      fav: this.favoritesOnly() ? '1' : null,
      page: this.paged() && this.currentPage() > 1 ? String(this.currentPage()) : null,
    };

    const current = this.route.snapshot.queryParamMap;
    if (
      (current.get('q') ?? null) === next.q &&
      (current.get('sort') ?? null) === next.sort &&
      (current.get('dir') ?? null) === next.dir &&
      (current.get('fav') ?? null) === next.fav &&
      (current.get('page') ?? null) === next.page
    ) {
      return;
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: next,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  private resetFeedAndReload(): void {
    this.feedVersion += 1;
    this.pendingReload = false;
    this.page.set(0);
    this.total.set(0);
    this.hasMore.set(true);
    this.items.set([]);
    this.loading.set(this.inFlight());
    this.loadingMore.set(false);
    this.error.set(null);
    this.loadMoreError.set(null);

    if (this.inFlight()) {
      this.pendingReload = true;
      return;
    }

    this.loadFeed();
  }

  private setupNameFilterDebounce(): void {
    this.nameFilterSubscription = this.nameFilterTerms
      .pipe(debounceTime(StudiosPageComponent.NAME_FILTER_DEBOUNCE_MS), distinctUntilChanged())
      .subscribe(() => {
        this.resetFeedAndReload();
      });
  }

  private setupResizeObserver(): void {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    this.resizeObserver = new ResizeObserver(() => this.updateGridColumns());
    this.resizeObserver.observe(this.controlsShell.nativeElement);
  }

  private updateGridColumns(): void {
    const columns = this.measureGridColumns();
    if (columns === this.gridColumns()) {
      return;
    }

    const firstRow = this.firstRow();
    this.gridColumns.set(columns);

    if (this.displayMode() === 'grid') {
      // Stay on the page that contains the studio that was first before the resize.
      this.currentPage.set(Math.floor(firstRow / this.rowsPerPage()) + 1);
      this.syncUrlWithCurrentFilters(true);
      this.reloadCurrentPage();
    }
  }

  private measureGridColumns(): number {
    if (window.innerWidth <= StudiosPageComponent.SINGLE_COLUMN_VIEWPORT_PX) {
      return 1;
    }

    const gap = StudiosPageComponent.GRID_GAP_PX;
    const width = this.controlsShell.nativeElement.offsetWidth;
    return Math.max(
      1,
      Math.floor((width + gap) / (StudiosPageComponent.GRID_MIN_CARD_WIDTH_PX + gap)),
    );
  }

  private setupIntersectionObserver(): void {
    if (!this.observer) {
      this.observer = new IntersectionObserver(
        (entries) => {
          const [entry] = entries;
          if (!entry) {
            return;
          }

          this.sentinelIntersecting = entry.isIntersecting;
          if (!entry.isIntersecting) {
            return;
          }

          if (this.inFlight() || !this.hasMore()) {
            return;
          }

          this.loadNextPage();
        },
        {
          root: null,
          rootMargin: '300px 0px',
          threshold: 0.01,
        },
      );
    }

    if (this.sentinelElement) {
      this.observer.observe(this.sentinelElement);
    }
  }

  private setStudioFavorite(studioId: string, isFavorite: boolean): void {
    this.items.update((current) =>
      current.map((item) => (item.id === studioId ? { ...item, isFavorite } : item)),
    );
  }

  private setFavoriteToggleBusy(studioId: string, busy: boolean): void {
    this.favoriteInFlightById.update((current) => {
      if (busy) {
        return {
          ...current,
          [studioId]: true,
        };
      }

      const next = { ...current };
      delete next[studioId];
      return next;
    });
  }
}
