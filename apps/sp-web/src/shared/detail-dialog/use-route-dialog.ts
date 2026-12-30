import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { readParam } from '../route-query';

type DialogParam = 'performer' | 'studio' | 'scene';

/**
 * What closes when a dialog opens. A scene opens above a performer or a studio. Those two take
 * the place of everything that is open, so that dialogs do not pile up.
 */
const REPLACES: Record<DialogParam, readonly DialogParam[]> = {
  performer: ['studio', 'scene'],
  studio: ['performer', 'scene'],
  scene: [],
};

/**
 * Opens details over the current page. What is open is in the address, so the Back button
 * closes the dialog, and a refresh or a shared link opens it again.
 */
function useRouteDialog(param: DialogParam) {
  const route = useRoute();
  const router = useRouter();
  const openId = computed(() => readParam(route.query, param)?.trim() || null);

  return {
    openId,
    open(id: string): void {
      const query = { ...route.query, [param]: id };
      for (const replaced of REPLACES[param]) {
        delete query[replaced];
      }
      void router.push({ query });
    },
    close(): void {
      if (openId.value) {
        const { [param]: _closed, ...query } = route.query;
        void router.replace({ query });
      }
    },
  };
}

export const usePerformerDialog = () => useRouteDialog('performer');
export const useStudioDialog = () => useRouteDialog('studio');
export const useSceneDialog = () => useRouteDialog('scene');

/** True for a click that the browser would not open in a new tab or window, or download. */
export const isPlainClick = (event: MouseEvent): boolean =>
  !(event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey);
