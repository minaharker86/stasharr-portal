<script setup lang="ts">
import Message from 'primevue/message';

defineProps<{ message: string }>();
const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <Message severity="error" class="app-page-message">{{ message }}</Message>
  <button type="button" class="retry-button" @click="emit('retry')">Retry</button>
</template>

<style scoped lang="scss">
.retry-button {
  margin-top: 0.5rem;
  padding: 0.45rem 0.75rem;
  border-radius: 6px;
  border: 1px solid var(--button-border);
  background: var(--button-bg);
  color: var(--button-text);
  font: inherit;
  cursor: pointer;
}

.retry-button:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}
</style>
