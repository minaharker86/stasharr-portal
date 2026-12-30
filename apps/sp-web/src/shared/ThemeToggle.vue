<script setup lang="ts">
import { useThemeStore } from '../core/preferences/theme.store';
import GlobalToggle from './GlobalToggle.vue';

const theme = useThemeStore();
</script>

<template>
  <GlobalToggle
    :label="theme.isDark ? 'Switch to light theme' : 'Switch to dark theme'"
    :icon="theme.isDark ? 'pi-sun' : 'pi-moon'"
    :pressed="theme.isDark"
    @toggle="theme.toggle"
  />
</template>
