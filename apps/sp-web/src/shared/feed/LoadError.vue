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
@use '../seerr';

.retry-button {
  @include seerr.button;
  margin-top: 0.5rem;
}
</style>
