import { defineStore } from 'pinia';
import { computed, readonly, ref, watchEffect } from 'vue';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'sp-theme';

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<ThemeMode>(readStoredTheme() ?? detectSystemTheme());

  watchEffect(
    () => {
      const root = document.documentElement;
      root.setAttribute('data-theme', theme.value);
      root.style.colorScheme = theme.value;
    },
    { flush: 'sync' },
  );

  function toggle(): void {
    theme.value = theme.value === 'dark' ? 'light' : 'dark';
    window.localStorage.setItem(STORAGE_KEY, theme.value);
  }

  return { theme: readonly(theme), isDark: computed(() => theme.value === 'dark'), toggle };
});

function readStoredTheme(): ThemeMode | null {
  const value = window.localStorage.getItem(STORAGE_KEY);
  return value === 'light' || value === 'dark' ? value : null;
}

function detectSystemTheme(): ThemeMode {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
