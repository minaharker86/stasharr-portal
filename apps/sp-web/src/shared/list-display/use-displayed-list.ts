import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  useListDisplayStore,
  type DisplayedList,
  type ListDisplayMode,
} from '../../core/preferences/list-display.store';
import { useInfiniteFeed } from '../feed/use-infinite-feed';
import { usePagedList } from '../feed/use-paged-list';
import { readParam, useRouteFilters } from '../route-query';

const FEED_PAGE_SIZE = 24;
const TABLE_ROWS = 25;
const GRID_ROWS = 3;
const GRID_GAP_PX = 12;

interface ListPage<T> {
  total: number;
  page: number;
  hasMore: boolean;
  items: T[];
}

interface DisplayedListOptions<T> {
  list: DisplayedList;
  /** Loads again when this changes. */
  query: () => unknown;
  load: (page: number, perPage: number, signal: AbortSignal) => Promise<ListPage<T>>;
  /** Shown when the API gives no explanation. */
  errorMessages: { first: string; more: string };
  /** An element that is as wide as the grid, and that is there before the items. */
  gridWidthOf: () => HTMLElement | null | undefined;
  /** The narrowest card in pixels. Infinity leaves room for only one column. */
  minCardWidth: (viewportWidth: number) => number;
}

/** A list that scrolls on, or that has pages with a grid or a table. The page is in the address. */
export function useDisplayedList<T extends { id: string }>(options: DisplayedListOptions<T>) {
  const { filters: addressPage, update } = useRouteFilters((query) => {
    const page = Number(readParam(query, 'page'));
    return Number.isInteger(page) && page > 0 ? page : 1;
  });

  // --- Layout ---

  const display = useListDisplayStore();
  const mode = computed(() => display.modes[options.list]);
  const paged = computed(() => mode.value !== 'infinite');
  const columns = ref(1);
  const rowsPerPage = computed(() =>
    mode.value === 'grid' ? columns.value * GRID_ROWS : TABLE_ROWS,
  );
  /** The page until the address has it too, so that a change of the layout loads only once. */
  const pendingPage = ref<number | null>(null);
  const currentPage = computed(() => pendingPage.value ?? addressPage.value);

  function goToPage(page: number, navigation?: { replace: boolean }): Promise<void> {
    return update({ page: page > 1 ? String(page) : null }, navigation);
  }

  async function changeLayout(change: () => void, page = 1): Promise<void> {
    pendingPage.value = page;
    change();
    await goToPage(page, { replace: true });
    pendingPage.value = null;
  }

  function measureColumns(): number {
    const width = options.gridWidthOf()?.offsetWidth ?? 0;
    const cardWidth = options.minCardWidth(window.innerWidth);
    return Math.max(1, Math.floor((width + GRID_GAP_PX) / (cardWidth + GRID_GAP_PX)));
  }

  const resizeObserver = new ResizeObserver(() => {
    const next = measureColumns();
    if (next === columns.value) {
      return;
    }
    const firstItem = (currentPage.value - 1) * rowsPerPage.value;
    if (mode.value === 'grid') {
      // Stay on the page with the item that was the first one before.
      void changeLayout(
        () => (columns.value = next),
        Math.floor(firstItem / (next * GRID_ROWS)) + 1,
      );
    } else {
      columns.value = next;
    }
  });

  // --- Items ---

  const feed = useInfiniteFeed<T>({
    load: (page, signal) => options.load(page, FEED_PAGE_SIZE, signal),
    errorMessages: options.errorMessages,
  });
  const pages = usePagedList<T>({
    load: options.load,
    errorMessage: options.errorMessages.first,
    // Happens after removing a favorite, and with old links.
    onPastEnd: (lastPage) => void goToPage(lastPage, { replace: true }),
  });
  const list = computed(() => (paged.value ? pages : feed));

  function reload(): void {
    if (paged.value) {
      void pages.show(currentPage.value, rowsPerPage.value);
    } else {
      feed.reload();
    }
  }

  onMounted(() => {
    // The number of items on a page of the grid depends on its width.
    columns.value = measureColumns();
    resizeObserver.observe(options.gridWidthOf()!);

    watch(
      [
        () => JSON.stringify([mode.value, options.query()]),
        () => paged.value && currentPage.value,
        () => paged.value && rowsPerPage.value,
      ],
      ([list], [previousList]) => {
        if (list !== previousList) {
          pages.clear();
        }
        reload();
      },
      { immediate: true },
    );
  });
  onBeforeUnmount(() => resizeObserver.disconnect());

  return {
    mode,
    setMode: (next: ListDisplayMode) =>
      void changeLayout(() => display.setMode(options.list, next)),
    paged,
    /** The columns of the grid with pages. The one that scrolls fits as many as it can. */
    gridStyle: computed(() =>
      mode.value === 'grid'
        ? { gridTemplateColumns: `repeat(${columns.value}, minmax(0, 1fr))` }
        : undefined,
    ),
    rowsPerPage,
    currentPage,
    goToPage: (page: number) => void goToPage(page),
    /** Changes something else that the list depends on, and starts at the first page. */
    changeLayout: (change: () => void) => void changeLayout(change),
    /** Changes filters in the address. Every filter starts again at the first page. */
    updateFilters: ((changes, navigation) =>
      update({ ...changes, page: null }, navigation)) as typeof update,
    /** For `FeedView`, which needs another key when `paged` changes. */
    list,
    items: computed(() => list.value.items.value),
    total: computed(() => list.value.total.value),
    loading: computed(() => list.value.loading.value),
    error: computed(() => list.value.error.value),
    /** Loads the current page again, or starts again at the top of the list that scrolls. */
    reload,
    patchItem(id: string, changes: Partial<T>): void {
      for (const { items } of [feed, pages]) {
        items.value = items.value.map((item) => (item.id === id ? { ...item, ...changes } : item));
      }
    },
  };
}
