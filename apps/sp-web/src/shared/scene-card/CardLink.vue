<script setup lang="ts">
import type { CardLinkTarget } from './card-link';

defineProps<{ target: CardLinkTarget }>();
</script>

<template>
  <RouterLink v-if="'to' in target" :to="target.to"><slot /></RouterLink>
  <a v-else :href="target.href || undefined" target="_blank" rel="noopener noreferrer"><slot /></a>
</template>
