<script setup lang="ts">
import { isPlainClick, useStudioDialog } from '../detail-dialog/use-route-dialog';

/**
 * Opens a studio in the dialog on a plain click. The link still points to the page of the
 * studio, so opening it in a new tab works.
 */
const { studioId } = defineProps<{ studioId: string }>();
const { open } = useStudioDialog();

function onClick(event: MouseEvent): void {
  if (isPlainClick(event)) {
    event.preventDefault();
    open(studioId);
  }
}
</script>

<template>
  <a :href="`/studio/${encodeURIComponent(studioId)}`" aria-haspopup="dialog" @click="onClick">
    <slot></slot>
  </a>
</template>
