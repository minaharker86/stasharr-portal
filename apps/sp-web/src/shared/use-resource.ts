import { onScopeDispose, ref, shallowRef } from 'vue';
import { apiErrorMessage } from '../core/api/http';

/** Loads one thing from the API, right away and again on `reload`. */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, errorMessage: string) {
  const data = shallowRef<T | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let request: AbortController | null = null;

  async function reload(): Promise<void> {
    request?.abort();
    const current = (request = new AbortController());
    loading.value = true;
    error.value = null;
    try {
      const response = await load(current.signal);
      if (current.signal.aborted) {
        return;
      }
      data.value = response;
    } catch (failure) {
      if (current.signal.aborted) {
        return;
      }
      error.value = apiErrorMessage(failure, errorMessage);
    }
    loading.value = false;
  }

  onScopeDispose(() => request?.abort());
  void reload();
  return { data, loading, error, reload };
}
