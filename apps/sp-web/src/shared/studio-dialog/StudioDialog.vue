<script setup lang="ts">
import Dialog from 'primevue/dialog';
import { defineAsyncComponent } from 'vue';
import { useStudioDialog } from './use-studio-dialog';

const StudioPage = defineAsyncComponent(() => import('../../features/studio/StudioPage.vue'));

const { studioId, close } = useStudioDialog();

function closeTopDialog(): void {
  // Escape reaches every open dialog. It must only close the request dialog above this one.
  if (!document.querySelector('.request-dialog')) {
    close();
  }
}
</script>

<template>
  <div class="studio-dialog-host">
    <Dialog
      :visible="studioId !== null"
      header="Studio"
      modal
      dismissable-mask
      block-scroll
      :draggable="false"
      append-to="self"
      class="studio-dialog"
      :style="{ width: 'min(1400px, 96vw)', height: '92dvh', maxHeight: '92dvh' }"
      :close-button-props="{
        severity: 'secondary',
        text: true,
        rounded: true,
        'aria-label': 'Close studio',
      }"
      @update:visible="closeTopDialog"
    >
      <!-- Another studio gets a new view, so that nothing of the previous one stays. -->
      <StudioPage v-if="studioId" :key="studioId" :studio-id="studioId" in-dialog />
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.studio-dialog-host {
  display: contents;
}

.studio-dialog-host :deep(.studio-dialog) {
  border: 1px solid var(--surface-dialog-border);
  background: var(--surface-dialog-background);
  box-shadow: var(--surface-dialog-shadow);
  color: var(--text-primary);
  overflow: hidden;
}

.studio-dialog-host :deep(.studio-dialog > .p-dialog-header) {
  padding: 0.6rem 1rem;
  border-bottom: 1px solid var(--surface-dialog-section-border);
}

.studio-dialog-host :deep(.studio-dialog > .p-dialog-content) {
  flex: 1;
  padding: 0;
}
</style>
