import { onScopeDispose, ref, shallowRef } from 'vue';
import { useDebounce } from './use-debounce';

/** Looks up options in the API while someone types. */
export function useRemoteSearch<T>(search: (term: string, signal: AbortSignal) => Promise<T[]>) {
  const term = ref('');
  const results = shallowRef<T[]>([]);
  const loading = ref(false);
  const failed = ref(false);
  let searchedTerm = '';
  let request: AbortController | null = null;

  const debounce = useDebounce(async (nextTerm: string) => {
    if (nextTerm === searchedTerm) {
      return;
    }
    searchedTerm = nextTerm;
    request?.abort();
    const current = (request = new AbortController());
    loading.value = true;
    failed.value = false;
    let found: T[] = [];
    try {
      found = await search(nextTerm, current.signal);
    } catch {
      if (current.signal.aborted) {
        return;
      }
      failed.value = true;
      // The same term may be tried again.
      searchedTerm = '';
    }
    if (current.signal.aborted) {
      return;
    }
    loading.value = false;
    results.value = found;
  });

  function setTerm(value: string): void {
    term.value = value.trim();
    if (term.value) {
      debounce.call(term.value);
      return;
    }

    debounce.cancel();
    request?.abort();
    searchedTerm = '';
    loading.value = false;
    failed.value = false;
    results.value = [];
  }

  onScopeDispose(() => request?.abort());
  return { term, results, loading, failed, setTerm };
}
