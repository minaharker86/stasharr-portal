import { useToast } from 'primevue/usetoast';

export const TOAST_GROUP = 'global';
const DEFAULT_LIFE_MS = 3400;
const ERROR_LIFE_MS = 4100;

/** Shows short messages in the corner. Call it in the setup of a component. */
export function useNotifications() {
  const toast = useToast();
  const show =
    (severity: 'success' | 'info' | 'error', life: number) => (summary: string, detail?: string) =>
      toast.add({ group: TOAST_GROUP, severity, summary, detail, life });

  return {
    success: show('success', DEFAULT_LIFE_MS),
    info: show('info', DEFAULT_LIFE_MS),
    error: show('error', ERROR_LIFE_MS),
  };
}
