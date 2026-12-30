import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';

export type ListDisplayMode = 'infinite' | 'grid' | 'table';
/** The pages with a choice of displays. Each one remembers its own. */
export type DisplayedList = 'studios' | 'performers' | 'scenes';

const storageKey = (list: DisplayedList) => `sp-${list}-display`;

export const useListDisplayStore = defineStore('list-display', () => {
  const modes = ref<Record<DisplayedList, ListDisplayMode>>({
    studios: readStoredMode('studios'),
    performers: readStoredMode('performers'),
    scenes: readStoredMode('scenes'),
  });

  function setMode(list: DisplayedList, next: ListDisplayMode): void {
    modes.value[list] = next;
    window.localStorage.setItem(storageKey(list), next);
  }

  return { modes: readonly(modes), setMode };
});

function readStoredMode(list: DisplayedList): ListDisplayMode {
  const value = window.localStorage.getItem(storageKey(list));
  return value === 'grid' || value === 'table' ? value : 'infinite';
}
