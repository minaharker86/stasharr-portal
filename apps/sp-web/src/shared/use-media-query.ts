import { onScopeDispose, readonly, ref, type Ref } from 'vue';

export function useMediaQuery(query: string): Readonly<Ref<boolean>> {
  const mediaQuery = window.matchMedia(query);
  const matches = ref(mediaQuery.matches);
  const update = (event: MediaQueryListEvent) => {
    matches.value = event.matches;
  };

  mediaQuery.addEventListener('change', update);
  onScopeDispose(() => mediaQuery.removeEventListener('change', update));
  return readonly(matches);
}
