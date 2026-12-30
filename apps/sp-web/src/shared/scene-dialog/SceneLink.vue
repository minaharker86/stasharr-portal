<script setup lang="ts">
import DetailLink from '../detail-dialog/DetailLink.vue';
import { useSceneDialog } from '../detail-dialog/use-route-dialog';

defineProps<{ sceneId: string }>();
const { open } = useSceneDialog();
</script>

<template>
  <DetailLink :path="`/scene/${encodeURIComponent(sceneId)}`" @open="open(sceneId)">
    <slot></slot>
  </DetailLink>
</template>
