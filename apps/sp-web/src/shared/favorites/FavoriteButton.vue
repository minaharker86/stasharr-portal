<script setup lang="ts">
import { computed } from 'vue';

const { subject, name, isFavorite } = defineProps<{
  /** What it is, without a capital. */
  subject: string;
  name: string;
  isFavorite: boolean;
  busy: boolean;
}>();

const label = computed(() => `${isFavorite ? 'Unfavorite' : 'Favorite'} ${subject}`);
</script>

<template>
  <button
    type="button"
    :class="{ 'is-favorite': isFavorite }"
    :disabled="busy"
    :aria-busy="busy"
    :aria-label="`${label} ${name}`"
    :title="label"
  >
    <i :class="isFavorite ? 'pi pi-star-fill' : 'pi pi-star'" aria-hidden="true"></i>
  </button>
</template>

<style scoped lang="scss">
/* The star in the corner of a card. */
.favorite-star {
  position: absolute;
  top: 0.45rem;
  right: 0.5rem;
  z-index: 1;
  width: 1.7rem;
  height: 1.7rem;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--media-surface-glass-border);
  border-radius: 999px;
  background: var(--media-surface-glass-background);
  color: var(--media-surface-text);
  cursor: pointer;
}

.favorite-star i {
  font-size: 0.95rem;
}

.favorite-star.is-favorite {
  color: var(--media-gold);
}

button:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

button:disabled {
  opacity: 0.75;
  cursor: wait;
}
</style>
