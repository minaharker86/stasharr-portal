import { onScopeDispose, ref, watch, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useDebounce } from '../use-debounce';

/**
 * The text in a search box. `apply` runs after a pause in typing. The box follows `current`,
 * the text that the shown items use, for example after the Back button.
 */
export function useTextFilter(current: () => string, apply: (text: string) => void): Ref<string> {
  const input = ref('');
  const debounce = useDebounce(apply);

  watch(
    current,
    (text) => {
      if (input.value.trim() !== text) {
        debounce.cancel();
        input.value = text;
      }
    },
    { immediate: true },
  );
  watch(input, (text) => {
    if (text.trim() === current()) {
      debounce.cancel();
    } else {
      debounce.call(text.trim());
    }
  });

  // A late change of the filter would cancel the navigation to another page.
  onScopeDispose(
    useRouter().beforeEach((to, from) => {
      if (to.path !== from.path) {
        debounce.cancel();
      }
    }),
  );

  return input;
}
