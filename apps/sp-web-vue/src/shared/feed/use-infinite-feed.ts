import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { apiErrorMessage } from '../../core/api/http';

interface FeedPage<T> {
  total: number;
  page: number;
  hasMore: boolean;
  items: T[];
}

interface InfiniteFeedOptions<T> {
  load: (page: number, signal: AbortSignal) => Promise<FeedPage<T>>;
  /** Shown when the API gives no explanation. */
  errorMessages: { first: string; more: string };
}

/**
 * A list that loads the next page when its end comes near the screen. Put `sentinel` on an
 * element after the list. After a failure, only `retry` or `reload` continues.
 */
export function useInfiniteFeed<T extends { id: string }>(options: InfiniteFeedOptions<T>) {
  const items = shallowRef<T[]>([]);
  const total = ref(0);
  const page = ref(0);
  const hasMore = ref(true);
  const inFlight = ref(false);
  const failure = ref<string | null>(null);
  const sentinel = ref<HTMLElement | null>(null);
  let request: AbortController | null = null;

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.at(-1)?.isIntersecting && !failure.value) {
        void loadNextPage();
      }
    },
    { rootMargin: '300px 0px', threshold: 0.01 },
  );

  watch(sentinel, (element) => {
    observer.disconnect();
    if (element) {
      observer.observe(element);
    }
  });

  onScopeDispose(() => {
    request?.abort();
    observer.disconnect();
  });

  async function loadNextPage(): Promise<void> {
    if (inFlight.value || !hasMore.value) {
      return;
    }

    const current = (request = new AbortController());
    const isFirstPage = page.value === 0;
    inFlight.value = true;
    failure.value = null;
    try {
      const response = await options.load(page.value + 1, current.signal);
      if (current.signal.aborted) {
        return;
      }
      // The catalog can change between two pages, which moves a loaded item to the next one.
      const loadedIds = new Set(items.value.map((item) => item.id));
      items.value = [...items.value, ...response.items.filter((item) => !loadedIds.has(item.id))];
      total.value = response.total;
      page.value = response.page;
      hasMore.value = response.hasMore;
    } catch (error) {
      if (current.signal.aborted) {
        return;
      }
      const { first, more } = options.errorMessages;
      failure.value = apiErrorMessage(error, isFirstPage ? first : more);
    }
    inFlight.value = false;

    // The observer only reports changes. Observing again tells whether the end is still near.
    await nextTick();
    if (sentinel.value && !failure.value && !current.signal.aborted) {
      observer.unobserve(sentinel.value);
      observer.observe(sentinel.value);
    }
  }

  /** Starts again from the first page and drops a request that is still running. */
  function reload(): void {
    request?.abort();
    items.value = [];
    total.value = 0;
    page.value = 0;
    hasMore.value = true;
    inFlight.value = false;
    void loadNextPage();
  }

  return {
    items,
    total,
    sentinel,
    loading: computed(() => inFlight.value && page.value === 0),
    loadingMore: computed(() => inFlight.value && page.value > 0),
    error: computed(() => (page.value === 0 ? failure.value : null)),
    loadMoreError: computed(() => (page.value > 0 ? failure.value : null)),
    retry: () => void loadNextPage(),
    reload,
  };
}
