import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

/** Lets the page under the studio dialog show whether automatic requests are on. */
export const useStudioAutoRequestsStore = defineStore('studio-auto-requests', () => {
  const lastChange = shallowRef<{ id: string; autoRequest: boolean } | null>(null);

  function report(id: string, autoRequest: boolean): void {
    lastChange.value = { id, autoRequest };
  }

  return { lastChange, report };
});
