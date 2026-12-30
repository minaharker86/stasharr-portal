import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

/** Lets the pages under a dialog update their own copy of a performer. */
export const usePerformerFavoritesStore = defineStore('performer-favorites', () => {
  const lastChange = shallowRef<{ id: string; isFavorite: boolean } | null>(null);

  function report(id: string, isFavorite: boolean): void {
    lastChange.value = { id, isFavorite };
  }

  return { lastChange, report };
});
