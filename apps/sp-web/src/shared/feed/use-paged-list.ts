import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { apiErrorMessage } from '../../core/api/http';

interface ListPage<T> {
  total: number;
  items: T[];
}

interface PagedListOptions<T> {
  load: (page: number, perPage: number, signal: AbortSignal) => Promise<ListPage<T>>;
  /** Shown when the API gives no explanation. */
  errorMessage: string;
  /** Called instead of showing an empty page after the last one. */
  onPastEnd: (lastPage: number) => void;
}

/** A list that shows one page at a time. */
export function usePagedList<T>(options: PagedListOptions<T>) {
  const items = shallowRef<T[]>([]);
  const total = ref(0);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let request: AbortController | null = null;
  let shown = { page: 1, perPage: 1 };

  /** Keeps the current items on screen until the page is there. */
  async function show(page: number, perPage: number): Promise<void> {
    request?.abort();
    const current = (request = new AbortController());
    shown = { page, perPage };
    loading.value = true;
    error.value = null;
    try {
      const response = await options.load(page, perPage, current.signal);
      if (current.signal.aborted) {
        return;
      }
      const lastPage = Math.max(1, Math.ceil(response.total / perPage));
      if (page > lastPage) {
        options.onPastEnd(lastPage);
        return;
      }
      total.value = response.total;
      items.value = response.items;
    } catch (failure) {
      if (current.signal.aborted) {
        return;
      }
      items.value = [];
      error.value = apiErrorMessage(failure, options.errorMessage);
    }
    loading.value = false;
  }

  function clear(): void {
    request?.abort();
    items.value = [];
    total.value = 0;
    loading.value = false;
    error.value = null;
  }

  onScopeDispose(() => request?.abort());

  return {
    items,
    total,
    loading,
    error,
    show,
    clear,
    retry: () => void show(shown.page, shown.perPage),
    // A page never loads more. These let `FeedView` show both kinds of lists.
    sentinel: ref<HTMLElement | null>(null),
    loadingMore: computed(() => false),
    loadMoreError: computed(() => null),
  };
}
