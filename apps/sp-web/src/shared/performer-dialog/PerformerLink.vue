<script setup lang="ts">
import DetailLink from '../detail-dialog/DetailLink.vue';
import { usePerformerDialog } from '../detail-dialog/use-route-dialog';

defineProps<{ performerId: string }>();
const { open } = usePerformerDialog();
</script>

<template>
  <DetailLink :path="`/performer/${encodeURIComponent(performerId)}`" @open="open(performerId)">
    <slot></slot>
  </DetailLink>
</template>
