import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';

const HIDE_EMPTY_STORAGE_KEY = 'sp-studios-hide-empty';

export const useStudiosDisplayStore = defineStore('studios-display', () => {
  /** On unless someone turned it off, because an empty studio has nothing to request. */
  const hideEmpty = ref(window.localStorage.getItem(HIDE_EMPTY_STORAGE_KEY) !== 'false');

  function setHideEmpty(next: boolean): void {
    hideEmpty.value = next;
    window.localStorage.setItem(HIDE_EMPTY_STORAGE_KEY, String(next));
  }

  return { hideEmpty: readonly(hideEmpty), setHideEmpty };
});
