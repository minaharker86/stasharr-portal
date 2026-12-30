import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';
import { http } from './http';
import type { RuntimeHealthResponse } from './runtime-health.types';

const POLL_INTERVAL_MS = 30_000;

export const useRuntimeHealthStore = defineStore('runtime-health', () => {
  const status = ref<RuntimeHealthResponse | null>(null);
  let inFlight: Promise<RuntimeHealthResponse> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let missedCheck = false;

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

  function check(): void {
    missedCheck = document.hidden;
    if (!missedCheck) {
      requestRefresh();
    }
  }

  /** Catches up when someone returns to a tab that skipped a check. */
  function onVisibilityChange(): void {
    if (missedCheck) {
      check();
    }
  }

  /** Checks now and then regularly while the tab is visible, until `stop`. Does nothing if it already runs. */
  function ensureStarted(): void {
    if (timer) {
      return;
    }
    timer = setInterval(check, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    check();
  }

  function stop(): void {
    if (timer) {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      timer = null;
    }
  }

  return { status: readonly(status), refresh, requestRefresh, ensureStarted, stop };
});
