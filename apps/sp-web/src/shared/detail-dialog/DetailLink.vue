<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { isPlainClick } from './use-route-dialog';

/**
 * Asks to open a dialog on a plain click. The link still points to the page with the same
 * details, which links back here, so opening it in a new tab works.
 */
const { path } = defineProps<{ path: string }>();
const emit = defineEmits<{ open: [] }>();
const route = useRoute();
const router = useRouter();

const href = computed(() => router.resolve({ path, query: { returnTo: route.fullPath } }).href);

function onClick(event: MouseEvent): void {
  if (isPlainClick(event)) {
    event.preventDefault();
    emit('open');
  }
}
</script>

<template>
  <a :href="href" aria-haspopup="dialog" @click="onClick"><slot></slot></a>
</template>
