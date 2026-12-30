import { defineStore } from 'pinia';
import { readonly, ref } from 'vue';

export type StudiosDisplayMode = 'infinite' | 'grid' | 'table';

const STORAGE_KEY = 'sp-studios-display';

export const useStudiosDisplayStore = defineStore('studios-display', () => {
  const mode = ref<StudiosDisplayMode>(readStoredMode());

  function setMode(next: StudiosDisplayMode): void {
    mode.value = next;
    window.localStorage.setItem(STORAGE_KEY, next);
  }

  return { mode: readonly(mode), setMode };
});

function readStoredMode(): StudiosDisplayMode {
  const value = window.localStorage.getItem(STORAGE_KEY);
  return value === 'grid' || value === 'table' ? value : 'infinite';
}
