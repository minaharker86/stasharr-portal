<script setup lang="ts">
import SceneLink from '../scene-dialog/SceneLink.vue';
import type { CardLinkTarget } from './card-link';

defineProps<{ target: CardLinkTarget }>();
</script>

<template>
  <SceneLink v-if="'sceneId' in target" :scene-id="target.sceneId"><slot /></SceneLink>
  <RouterLink v-else-if="'to' in target" :to="target.to"><slot /></RouterLink>
  <a v-else :href="target.href || undefined" target="_blank" rel="noopener noreferrer"><slot /></a>
</template>
