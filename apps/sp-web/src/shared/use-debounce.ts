import { onScopeDispose } from 'vue';

/** Runs only the last call, once there were no new calls for `delayMs`. */
export function useDebounce<Args extends unknown[]>(run: (...args: Args) => void, delayMs = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => clearTimeout(timer);
  onScopeDispose(cancel);

  return {
    cancel,
    call(...args: Args): void {
      cancel();
      timer = setTimeout(() => run(...args), delayMs);
    },
  };
}
