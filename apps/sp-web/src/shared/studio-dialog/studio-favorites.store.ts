import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

/** Lets the page under the studio dialog update its own copy of a studio. */
export const useStudioFavoritesStore = defineStore('studio-favorites', () => {
  const lastChange = shallowRef<{ id: string; isFavorite: boolean } | null>(null);

  function report(id: string, isFavorite: boolean): void {
    lastChange.value = { id, isFavorite };
  }

  return { lastChange, report };
});
