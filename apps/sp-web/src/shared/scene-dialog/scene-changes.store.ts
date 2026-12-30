import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

/** Lets the page under the scene dialog mark a scene that was requested in the dialog. */
export const useSceneChangesStore = defineStore('scene-changes', () => {
  const lastRequest = shallowRef<{ sceneId: string } | null>(null);

  function reportRequest(sceneId: string): void {
    lastRequest.value = { sceneId };
  }

  return { lastRequest, reportRequest };
});
