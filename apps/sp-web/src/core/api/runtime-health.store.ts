import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';
import { http } from './http';
import type { RuntimeHealthResponse } from './runtime-health.types';

const POLL_INTERVAL_MS = 30_000;

export const useRuntimeHealthStore = defineStore('runtime-health', () => {
  const status = ref<RuntimeHealthResponse | null>(null);
  let inFlight: Promise<RuntimeHealthResponse> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  /** Asks the API to check the services now. Calls made during a check share its result. */
  function refresh(): Promise<RuntimeHealthResponse> {
    inFlight ??= http
      .post<RuntimeHealthResponse>('/api/health/runtime/refresh')
      .then((next) => (status.value = next))
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  /** Refreshes in the background. A failure keeps the last known status. */
  function requestRefresh(): void {
    refresh().catch(() => {});
  }

  /** Checks now and then regularly, until `stop`. Does nothing if it already runs. */
  function ensureStarted(): void {
    if (timer) {
      return;
    }
    timer = setInterval(requestRefresh, POLL_INTERVAL_MS);
    requestRefresh();
  }

  function stop(): void {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { status: readonly(status), refresh, requestRefresh, ensureStarted, stop };
});
