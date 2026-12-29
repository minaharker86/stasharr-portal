import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';
import { http } from './http';
import type { SetupStatusResponse } from './setup.types';

export const useSetupStore = defineStore('setup', () => {
  const status = ref<SetupStatusResponse | null>(null);
  let latestRequest = 0;

  async function refresh(): Promise<SetupStatusResponse> {
    const request = ++latestRequest;
    const next = await http.get<SetupStatusResponse>('/api/setup/status');
    // A slow response must not replace a newer one.
    if (request === latestRequest) {
      status.value = next;
    }
    return next;
  }

  return { status: readonly(status), refresh };
});
