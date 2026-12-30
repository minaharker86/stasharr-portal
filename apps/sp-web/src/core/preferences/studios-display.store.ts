import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';

export type StudiosDisplayMode = 'infinite' | 'grid' | 'table';

const STORAGE_KEY = 'sp-studios-display';
const HIDE_EMPTY_STORAGE_KEY = 'sp-studios-hide-empty';

export const useStudiosDisplayStore = defineStore('studios-display', () => {
  const mode = ref<StudiosDisplayMode>(readStoredMode());
  /** On unless someone turned it off, because an empty studio has nothing to request. */
  const hideEmpty = ref(window.localStorage.getItem(HIDE_EMPTY_STORAGE_KEY) !== 'false');

  function setMode(next: StudiosDisplayMode): void {
    mode.value = next;
    window.localStorage.setItem(STORAGE_KEY, next);
  }

  function setHideEmpty(next: boolean): void {
    hideEmpty.value = next;
    window.localStorage.setItem(HIDE_EMPTY_STORAGE_KEY, String(next));
  }

  return { mode: readonly(mode), setMode, hideEmpty: readonly(hideEmpty), setHideEmpty };
});

function readStoredMode(): StudiosDisplayMode {
  const value = window.localStorage.getItem(STORAGE_KEY);
  return value === 'grid' || value === 'table' ? value : 'infinite';
}
