<script setup lang="ts">
import Dialog from 'primevue/dialog';
import { useKeepPageLocked } from './use-keep-page-locked';

/** The frame around the details of a scene, a studio, or a performer. */
const { coveredBy } = defineProps<{
  open: boolean;
  header: string;
  closeLabel: string;
  /** Matches the dialogs that can be open above this one. */
  coveredBy: string;
}>();
const emit = defineEmits<{ close: [] }>();
defineOptions({ inheritAttrs: false });

const keepPageLocked = useKeepPageLocked();

function closeTopDialog(): void {
  // Escape reaches every open dialog. It must only close the one on top.
  if (!document.querySelector(coveredBy)) {
    emit('close');
  }
}
</script>

<template>
  <div class="detail-dialog-host">
    <Dialog
      v-bind="$attrs"
      :visible="open"
      :header="header"
      modal
      dismissable-mask
      block-scroll
      :draggable="false"
      append-to="self"
      class="detail-dialog"
      :style="{ width: 'min(1400px, 96vw)', height: '92dvh', maxHeight: '92dvh' }"
      :close-button-props="{
        severity: 'secondary',
        text: true,
        rounded: true,
        'aria-label': closeLabel,
      }"
      @update:visible="closeTopDialog"
      @after-hide="keepPageLocked"
    >
      <slot></slot>
    </Dialog>
  </div>
</template>

<style scoped lang="scss">
.detail-dialog-host {
  display: contents;
}

.detail-dialog-host :deep(.detail-dialog) {
  border: 1px solid var(--surface-dialog-border);
  background: var(--surface-dialog-background);
  box-shadow: var(--surface-dialog-shadow);
  color: var(--text-primary);
  overflow: hidden;
}

.detail-dialog-host :deep(.detail-dialog > .p-dialog-header) {
  padding: 0.6rem 1rem;
  border-bottom: 1px solid var(--surface-dialog-section-border);
}

.detail-dialog-host :deep(.detail-dialog > .p-dialog-content) {
  flex: 1;
  padding: 0;
}
</style>
