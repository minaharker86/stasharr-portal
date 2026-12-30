import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { readParam } from '../route-query';

const QUERY_PARAM = 'studio';

/**
 * Opens a studio over the current page. The open studio is in the address, so the Back button
 * closes the dialog, and a refresh or a shared link opens it again.
 */
export function useStudioDialog() {
  const route = useRoute();
  const router = useRouter();
  const studioId = computed(() => readParam(route.query, QUERY_PARAM)?.trim() || null);

  return {
    studioId,
    open(id: string): void {
      void router.push({ query: { ...route.query, [QUERY_PARAM]: id } });
    },
    close(): void {
      if (studioId.value) {
        const { [QUERY_PARAM]: _closed, ...query } = route.query;
        void router.replace({ query });
      }
    },
  };
}
