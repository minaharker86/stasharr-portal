import { defineStore } from 'pinia';
import { readonly, ref, watchEffect } from 'vue';

const STORAGE_KEY = 'sp-images';

export const useImageObscurationStore = defineStore('image-obscuration', () => {
  const isObscured = ref(window.localStorage.getItem(STORAGE_KEY) === 'obscured');

  watchEffect(
    () => {
      if (isObscured.value) {
        document.documentElement.setAttribute('data-images', 'obscured');
      } else {
        document.documentElement.removeAttribute('data-images');
      }
    },
    { flush: 'sync' },
  );

  function toggle(): void {
    isObscured.value = !isObscured.value;
    window.localStorage.setItem(STORAGE_KEY, isObscured.value ? 'obscured' : 'clear');
  }

  return { isObscured: readonly(isObscured), toggle };
});
