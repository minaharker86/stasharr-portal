import { blockBodyScroll } from 'primevue/utils';
import { usePerformerDialog, useSceneDialog, useStudioDialog } from './use-route-dialog';

/**
 * PrimeVue lets the page scroll again when any dialog closes or is removed. Call the returned
 * function after that, so that the page stays locked while another of these dialogs is open.
 */
export function useKeepPageLocked(): () => void {
  const openIds = [usePerformerDialog(), useStudioDialog(), useSceneDialog()].map(
    ({ openId }) => openId,
  );
  return () => {
    if (openIds.some(({ value }) => value !== null)) {
      blockBodyScroll();
    }
  };
}
