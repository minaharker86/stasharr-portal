<script setup lang="ts">
import ConfirmDialog from 'primevue/confirmdialog';
import Toast from 'primevue/toast';
import { TOAST_GROUP } from './core/notifications/use-notifications';
import ImageObscurationToggle from './shared/ImageObscurationToggle.vue';
import ThemeToggle from './shared/ThemeToggle.vue';
</script>

<template>
  <div class="app-shell">
    <div class="global-controls">
      <ThemeToggle />
      <ImageObscurationToggle />
    </div>
    <RouterView />
    <Toast :group="TOAST_GROUP" position="bottom-right" class="app-toast" :base-z-index="1200" />
    <ConfirmDialog group="app-destructive" class="app-confirm-dialog" />
  </div>
</template>

<style scoped lang="scss">
.app-shell {
  min-height: 100dvh;
  background: var(--app-bg);
  color: var(--text-primary);
}

.global-controls {
  position: fixed;
  top: 0.7rem;
  right: 0.8rem;
  display: flex;
  flex-direction: row;
  gap: 0.45rem;
  z-index: 1000;
  align-items: center;
}

@media (max-width: 700px) {
  .global-controls {
    top: 0.55rem;
    right: 0.55rem;
    gap: 0.35rem;
  }
}
</style>
